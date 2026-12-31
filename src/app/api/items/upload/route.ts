import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentUser } from '@/lib/auth';
import { buildR2Key, deleteR2Object, putR2Object } from '@/lib/r2';
import { getAppSettings } from '@/lib/settings';
import {
  resolveItemExpiresAt,
  sanitizeFilename,
  SERVER_UPLOAD_MAX_BYTES,
} from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError('Unauthorized. Please sign in.', 401);
    }

    const formData = await req.formData();
    const file = formData.get('file');
    const ttlRaw = formData.get('ttl');
    const ttl = typeof ttlRaw === 'string' ? ttlRaw : 'default';

    if (!(file instanceof File)) {
      return jsonError('No file provided.', 400);
    }

    if (file.size > SERVER_UPLOAD_MAX_BYTES) {
      return jsonError(
        'File exceeds the 4 MB fallback limit. Configure storage CORS for direct large uploads.',
        413,
      );
    }

    const displayName = sanitizeFilename(file.name);
    const mimeType = file.type || 'application/octet-stream';
    const r2Key = buildR2Key(user.id, displayName);
    const buffer = Buffer.from(await file.arrayBuffer());

    await putR2Object(r2Key, buffer, mimeType);

    try {
      const { items } = await getCollections();
      const now = new Date();
      const settings = await getAppSettings();
      const expiresAt = resolveItemExpiresAt(ttl, settings, now, false);

      const doc: ItemDoc = {
        _id: crypto.randomUUID(),
        userId: user.id,
        kind: 'file',
        displayName,
        r2Key,
        mimeType,
        sizeBytes: buffer.byteLength,
        textPreview: null,
        expiresAt,
        createdAt: now,
        updatedAt: now,
      };

      await items.insertOne(doc);

      return NextResponse.json({ item: serializeItem(doc) }, { status: 201 });
    } catch (dbErr) {
      // Clean up R2 object if DB insert fails
      await deleteR2Object(r2Key).catch(() => undefined);
      throw dbErr;
    }
  } catch (err) {
    console.error('[POST /api/items/upload]', err);
    return jsonError(getErrorMessage(err, 'Unable to upload file.'), 500);
  }
}
