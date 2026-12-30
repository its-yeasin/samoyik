import { NextResponse } from 'next/server';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentUser } from '@/lib/auth';
import { buildR2Key, createPresignedPutUrl } from '@/lib/r2';
import { MAX_FILE_BYTES, sanitizeFilename } from '@/lib/validation';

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

    const rawFilename = (body as { filename?: unknown }).filename;
    const rawMimeType = (body as { mimeType?: unknown }).mimeType;
    const rawSize = Number((body as { sizeBytes?: unknown }).sizeBytes ?? 0);

    if (typeof rawFilename !== 'string' || !rawFilename.trim()) {
      return jsonError('Filename is required.', 400);
    }
    if (!Number.isFinite(rawSize) || rawSize < 0) {
      return jsonError('Invalid file size.', 400);
    }
    if (rawSize > MAX_FILE_BYTES) {
      return jsonError('File exceeds the maximum upload size of 500 MB.', 413);
    }

    const displayName = sanitizeFilename(rawFilename);
    const mimeType =
      typeof rawMimeType === 'string' && rawMimeType.trim()
        ? rawMimeType.trim()
        : 'application/octet-stream';

    const r2Key = buildR2Key(user.id, displayName);
    const uploadUrl = await createPresignedPutUrl(r2Key, mimeType, 900);

    return NextResponse.json({
      uploadUrl,
      r2Key,
      displayName,
      mimeType,
    });
  } catch (err) {
    console.error('[POST /api/items/presign]', err);
    return jsonError(getErrorMessage(err, 'Could not prepare upload URL.'), 500);
  }
}
