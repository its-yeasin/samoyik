import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin, getCurrentUser } from '@/lib/auth';
import { getR2ObjectText } from '@/lib/r2';
import { isUuid } from '@/lib/validation';

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    if (!isUuid(id)) {
      return jsonError('Invalid item ID.', 400);
    }

    const [user, admin] = await Promise.all([getCurrentUser(), getCurrentAdmin()]);
    if (!user && !admin) {
      return jsonError('Unauthorized.', 401);
    }

    const { items } = await getCollections();
    const item = await items.findOne({ _id: id });
    if (!item) {
      return jsonError('Item not found.', 404);
    }

    if (!admin && (!user || item.userId !== user.id)) {
      return jsonError('Forbidden.', 403);
    }

    if (item.kind !== 'text' && !item.mimeType.startsWith('text/')) {
      return jsonError('Preview is only available for text items.', 400);
    }

    const content = await getR2ObjectText(item.r2Key);
    return NextResponse.json({
      id: item._id,
      displayName: item.displayName,
      mimeType: item.mimeType,
      sizeBytes: Number(item.sizeBytes),
      content,
    });
  } catch (err) {
    console.error('[GET /api/items/[id]/content]', err);
    return jsonError(getErrorMessage(err, 'Unable to read text content.'), 500);
  }
}
