import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentUser } from '@/lib/auth';
import { buildR2Key, deleteR2Object, putR2Object } from '@/lib/r2';
import { getAppSettings } from '@/lib/settings';
import {
  buildTextFilename,
  buildTextPreview,
  MAX_TEXT_BYTES,
  resolveItemExpiresAt,
} from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError('Unauthorized. Please sign in.', 401);
    }

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { title, content, ttl } = body as {
      title?: string | null;
      content?: unknown;
      ttl?: string | null;
    };

    if (typeof content !== 'string' || content.length === 0) {
      return jsonError('Text content cannot be empty.', 400);
    }

    const buffer = Buffer.from(content, 'utf8');
    if (buffer.byteLength > MAX_TEXT_BYTES) {
      return jsonError('Text note exceeds the 2 MB limit.', 413);
    }

    const displayName = buildTextFilename(typeof title === 'string' ? title : '');
    const mimeType = 'text/plain; charset=utf-8';
    const r2Key = buildR2Key(user.id, displayName);

    await putR2Object(r2Key, buffer, mimeType);

    try {
      const { items } = await getCollections();
      const now = new Date();
      const settings = await getAppSettings();
      const expiresAt = resolveItemExpiresAt(ttl, settings, now, false);
      const textPreview = buildTextPreview(content);

      const doc: ItemDoc = {
        _id: crypto.randomUUID(),
        userId: user.id,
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

      return NextResponse.json({ item: serializeItem(doc) }, { status: 201 });
    } catch (dbErr) {
      await deleteR2Object(r2Key).catch(() => undefined);
      throw dbErr;
    }
  } catch (err) {
    console.error('[POST /api/items/text]', err);
    return jsonError(getErrorMessage(err, 'Unable to save text note.'), 500);
  }
}
