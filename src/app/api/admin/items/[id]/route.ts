import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { deleteR2Object, putR2Object } from '@/lib/r2';
import {
  buildTextPreview,
  isUuid,
  MAX_TEXT_BYTES,
  resolveExpiresAt,
  sanitizeFilename,
} from '@/lib/validation';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { id } = await context.params;
    if (!isUuid(id)) return jsonError('Invalid item ID.', 400);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { items, users } = await getCollections();
    const existing = await items.findOne({ _id: id });
    if (!existing) return jsonError('Item not found.', 404);

    const updates: Partial<ItemDoc> = { updatedAt: new Date() };

    if ('displayName' in body && typeof (body as { displayName?: unknown }).displayName === 'string') {
      const cleaned = sanitizeFilename((body as { displayName: string }).displayName);
      if (!cleaned) return jsonError('Display name cannot be empty.', 400);
      updates.displayName = cleaned;
    }

    if ('userId' in body && (body as { userId?: unknown }).userId !== undefined) {
      const targetUserId = (body as { userId?: unknown }).userId;
      if (!isUuid(targetUserId)) return jsonError('Invalid target user ID.', 400);
      const targetUser = await users.findOne(
        { _id: targetUserId },
        { projection: { _id: 1 } },
      );
      if (!targetUser) return jsonError('Target user does not exist.', 404);
      updates.userId = targetUser._id;
    }

    if ('expiresAt' in body) {
      const rawExp = (body as { expiresAt?: string | null }).expiresAt;
      if (rawExp === null || rawExp === '' || rawExp === 'never') {
        updates.expiresAt = null;
      } else if (typeof rawExp === 'string') {
        const resolved = resolveExpiresAt(rawExp, new Date(), '7d');
        if (!resolved) return jsonError('Invalid expiry date/duration.', 400);
        updates.expiresAt = resolved;
      }
    }

    if ('textContent' in body && typeof (body as { textContent?: unknown }).textContent === 'string') {
      if (existing.kind !== 'text' && !existing.mimeType.startsWith('text/')) {
        return jsonError('Only text items can have their content edited directly.', 400);
      }
      const nextText = (body as { textContent: string }).textContent;
      const buffer = Buffer.from(nextText, 'utf8');
      if (buffer.byteLength > MAX_TEXT_BYTES) {
        return jsonError('Text content exceeds the 2 MB limit.', 413);
      }
      await putR2Object(existing.r2Key, buffer, existing.mimeType || 'text/plain; charset=utf-8');
      updates.sizeBytes = buffer.byteLength;
      updates.textPreview = buildTextPreview(nextText);
    }

    const updated = await items.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { returnDocument: 'after' },
    );

    if (!updated) return jsonError('Item not found.', 404);

    const owner = await users.findOne(
      { _id: updated.userId },
      { projection: { username: 1 } },
    );

    return NextResponse.json({
      item: {
        ...serializeItem(updated),
        ownerUsername: owner?.username ?? 'unknown',
        r2Key: updated.r2Key,
      },
    });
  } catch (err) {
    console.error('[PATCH /api/admin/items/[id]]', err);
    return jsonError(getErrorMessage(err, 'Unable to update item.'), 500);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { id } = await context.params;
    if (!isUuid(id)) return jsonError('Invalid item ID.', 400);

    const { items } = await getCollections();
    const existing = await items.findOne({ _id: id });
    if (!existing) return jsonError('Item not found.', 404);

    // Delete from R2 first!
    await deleteR2Object(existing.r2Key);
    await items.deleteOne({ _id: existing._id });

    return NextResponse.json({ ok: true, id: existing._id });
  } catch (err) {
    console.error('[DELETE /api/admin/items/[id]]', err);
    return jsonError(getErrorMessage(err, 'Failed to delete item from storage.'), 500);
  }
}
