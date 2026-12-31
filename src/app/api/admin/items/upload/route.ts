import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { buildR2Key, deleteR2Object, putR2Object } from '@/lib/r2';
import { getAppSettings } from '@/lib/settings';
import {
  isUuid,
  resolveItemExpiresAt,
  sanitizeFilename,
  SERVER_UPLOAD_MAX_BYTES,
} from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const formData = await req.formData();
    const userId = formData.get('userId');
    const file = formData.get('file');
    const ttlRaw = formData.get('ttl');
    const ttl = typeof ttlRaw === 'string' ? ttlRaw : 'default';

    if (!isUuid(userId)) return jsonError('Please select a valid user.', 400);
    if (!(file instanceof File)) return jsonError('No file provided.', 400);
    if (file.size > SERVER_UPLOAD_MAX_BYTES) {
      return jsonError(
        'File exceeds the 4 MB fallback limit. Configure storage CORS for direct large uploads.',
        413,
      );
    }

    const { users, items } = await getCollections();
    const owner = await users.findOne({ _id: userId }, { projection: { _id: 1, username: 1 } });
    if (!owner) return jsonError('Selected user not found.', 404);

    const displayName = sanitizeFilename(file.name);
    const mimeType = file.type || 'application/octet-stream';
    const r2Key = buildR2Key(owner._id, displayName);
    const buffer = Buffer.from(await file.arrayBuffer());

    await putR2Object(r2Key, buffer, mimeType);

    try {
      const now = new Date();
      const settings = await getAppSettings();
      const expiresAt = resolveItemExpiresAt(ttl, settings, now, true);
      const doc: ItemDoc = {
        _id: crypto.randomUUID(),
        userId: owner._id,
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
    console.error('[POST /api/admin/items/upload]', err);
    return jsonError(getErrorMessage(err, 'Unable to upload file.'), 500);
  }
}
