import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { headR2Object } from '@/lib/r2';
import { getAppSettings } from '@/lib/settings';
import { isUuid, resolveItemExpiresAt, sanitizeFilename } from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { userId, r2Key, displayName, mimeType, ttl } = body as {
      userId?: unknown;
      r2Key?: unknown;
      displayName?: unknown;
      mimeType?: unknown;
      ttl?: string | null;
    };

    if (!isUuid(userId)) return jsonError('Invalid user ID.', 400);
    const expectedPrefix = `uploads/${userId}/`;
    if (typeof r2Key !== 'string' || !r2Key.startsWith(expectedPrefix) || r2Key.includes('..')) {
      return jsonError('Invalid storage key.', 400);
    }

    const { users, items } = await getCollections();
    const owner = await users.findOne({ _id: userId }, { projection: { _id: 1, username: 1 } });
    if (!owner) return jsonError('Selected user not found.', 404);

    const head = await headR2Object(r2Key);
    if (!head) return jsonError('Uploaded file was not found in storage.', 400);

    const safeName = sanitizeFilename(typeof displayName === 'string' ? displayName : 'file');
    const resolvedMime =
      (typeof mimeType === 'string' && mimeType.trim()) ||
      head.contentType ||
      'application/octet-stream';
    const now = new Date();
    const settings = await getAppSettings();
    const expiresAt = resolveItemExpiresAt(ttl, settings, now, true);

    const doc: ItemDoc = {
      _id: crypto.randomUUID(),
      userId: owner._id,
      kind: 'file',
      displayName: safeName,
      r2Key,
      mimeType: resolvedMime,
      sizeBytes: head.contentLength,
      textPreview: null,
      expiresAt,
      createdAt: now,
      updatedAt: now,
    };

    await items.insertOne(doc);

    return NextResponse.json(
      {
        item: {
          ...serializeItem(doc),
          ownerUsername: owner.username,
          r2Key: doc.r2Key,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('[POST /api/admin/items/confirm]', err);
    return jsonError(getErrorMessage(err, 'Could not finalize uploaded file.'), 500);
  }
}
