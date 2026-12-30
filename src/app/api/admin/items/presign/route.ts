import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { buildR2Key, createPresignedPutUrl } from '@/lib/r2';
import { isUuid, MAX_FILE_BYTES, sanitizeFilename } from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { userId, filename, mimeType, sizeBytes } = body as {
      userId?: unknown;
      filename?: unknown;
      mimeType?: unknown;
      sizeBytes?: unknown;
    };

    if (!isUuid(userId)) return jsonError('Please select a valid user.', 400);
    if (typeof filename !== 'string' || !filename.trim()) {
      return jsonError('Filename is required.', 400);
    }
    const size = Number(sizeBytes ?? 0);
    if (!Number.isFinite(size) || size < 0) return jsonError('Invalid file size.', 400);
    if (size > MAX_FILE_BYTES) return jsonError('File exceeds maximum size of 500 MB.', 413);

    const { users } = await getCollections();
    const owner = await users.findOne({ _id: userId }, { projection: { _id: 1 } });
    if (!owner) return jsonError('Selected user not found.', 404);

    const displayName = sanitizeFilename(filename);
    const resolvedMime =
      typeof mimeType === 'string' && mimeType.trim()
        ? mimeType.trim()
        : 'application/octet-stream';
    const r2Key = buildR2Key(owner._id, displayName);
    const uploadUrl = await createPresignedPutUrl(r2Key, resolvedMime, 900);

    return NextResponse.json({
      uploadUrl,
      r2Key,
      displayName,
      mimeType: resolvedMime,
      userId: owner._id,
    });
  } catch (err) {
    console.error('[POST /api/admin/items/presign]', err);
    return jsonError(getErrorMessage(err, 'Could not prepare upload URL.'), 500);
  }
}
