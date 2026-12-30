import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin, getCurrentUser } from '@/lib/auth';
import { deleteR2Object } from '@/lib/r2';
import { isUuid } from '@/lib/validation';

export async function DELETE(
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

    // MUST remove from R2 first so DB document is never removed if R2 deletion fails
    await deleteR2Object(item.r2Key);
    await items.deleteOne({ _id: item._id });

    return NextResponse.json({ ok: true, id: item._id });
  } catch (err) {
    console.error('[DELETE /api/items/[id]]', err);
    return jsonError(getErrorMessage(err, 'Failed to remove item from storage.'), 500);
  }
}
