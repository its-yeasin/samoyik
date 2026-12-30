import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin, getCurrentUser } from '@/lib/auth';
import { createPresignedGetUrl } from '@/lib/r2';
import { isUuid } from '@/lib/validation';

export async function GET(
  req: Request,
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

    const url = await createPresignedGetUrl(item.r2Key, item.displayName, 300);
    const { searchParams } = new URL(req.url);
    if (searchParams.get('mode') === 'url') {
      return NextResponse.json({ url, filename: item.displayName });
    }

    return NextResponse.redirect(url, 302);
  } catch (err) {
    console.error('[GET /api/items/[id]/download]', err);
    return jsonError(getErrorMessage(err, 'Unable to generate download link.'), 500);
  }
}
