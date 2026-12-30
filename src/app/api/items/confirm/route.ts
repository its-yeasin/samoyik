import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentUser } from '@/lib/auth';
import { headR2Object } from '@/lib/r2';
import { getAppSettings } from '@/lib/settings';
import { resolveItemExpiresAt, sanitizeFilename } from '@/lib/validation';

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

    const { r2Key, displayName, mimeType, ttl } = body as {
      r2Key?: unknown;
      displayName?: unknown;
      mimeType?: unknown;
      ttl?: string | null;
    };

    const expectedPrefix = `uploads/${user.id}/`;
    if (typeof r2Key !== 'string' || !r2Key.startsWith(expectedPrefix) || r2Key.includes('..')) {
      return jsonError('Invalid storage key.', 400);
    }

    const head = await headR2Object(r2Key);
    if (!head) {
      return jsonError('Uploaded file was not found in storage. Please try again.', 400);
    }

    const safeName = sanitizeFilename(typeof displayName === 'string' ? displayName : 'file');
    const resolvedMime =
      (typeof mimeType === 'string' && mimeType.trim()) ||
      head.contentType ||
      'application/octet-stream';
    const now = new Date();
    const settings = await getAppSettings();
    const expiresAt = resolveItemExpiresAt(ttl, settings, now, false);

    const { items } = await getCollections();
    const doc: ItemDoc = {
      _id: crypto.randomUUID(),
      userId: user.id,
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

    return NextResponse.json({ item: serializeItem(doc) }, { status: 201 });
  } catch (err) {
    console.error('[POST /api/items/confirm]', err);
    return jsonError(getErrorMessage(err, 'Could not finalize uploaded file.'), 500);
  }
}
