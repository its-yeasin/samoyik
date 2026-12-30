import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { buildR2Key, deleteR2Object, putR2Object } from '@/lib/r2';
import { getAppSettings } from '@/lib/settings';
import {
  buildTextFilename,
  buildTextPreview,
  isUuid,
  MAX_TEXT_BYTES,
  resolveItemExpiresAt,
} from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { userId, title, content, ttl } = body as {
      userId?: unknown;
      title?: string | null;
      content?: unknown;
      ttl?: string | null;
    };

    if (!isUuid(userId)) {
      return jsonError('Please select a valid user.', 400);
    }
    if (typeof content !== 'string' || content.length === 0) {
      return jsonError('Text content cannot be empty.', 400);
    }

    const buffer = Buffer.from(content, 'utf8');
    if (buffer.byteLength > MAX_TEXT_BYTES) {
      return jsonError('Text note exceeds the 2 MB limit.', 413);
    }

    const { users, items } = await getCollections();
    const owner = await users.findOne({ _id: userId }, { projection: { _id: 1, username: 1 } });
    if (!owner) {
      return jsonError('Selected user was not found.', 404);
    }

    const displayName = buildTextFilename(typeof title === 'string' ? title : '');
    const mimeType = 'text/plain; charset=utf-8';
    const r2Key = buildR2Key(owner._id, displayName);

    await putR2Object(r2Key, buffer, mimeType);

    try {
      const now = new Date();
      const settings = await getAppSettings();
      const expiresAt = resolveItemExpiresAt(ttl, settings, now, true);
      const textPreview = buildTextPreview(content);

      const doc: ItemDoc = {
        _id: crypto.randomUUID(),
        userId: owner._id,
        kind: 'text',
        displayName,
        r2Key,
        mimeType,
        sizeBytes: buffer.byteLength,
        textPreview,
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
    } catch (dbErr) {
      await deleteR2Object(r2Key).catch(() => undefined);
      throw dbErr;
    }
  } catch (err) {
    console.error('[POST /api/admin/items/text]', err);
    return jsonError(getErrorMessage(err, 'Unable to create text item.'), 500);
  }
}
