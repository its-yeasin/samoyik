import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { deleteR2Objects } from '@/lib/r2';
import { isUuid } from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const rawIds = (body as { ids?: unknown }).ids;
    if (!Array.isArray(rawIds) || rawIds.length === 0) {
      return jsonError('Select at least one item to delete.', 400);
    }

    const validIds = Array.from(new Set(rawIds.filter(isUuid)));
    if (validIds.length === 0) {
      return jsonError('No valid item IDs provided.', 400);
    }

    const { items } = await getCollections();
    const matched = await items
      .find({ _id: { $in: validIds } }, { projection: { _id: 1, r2Key: 1 } })
      .toArray();

    if (matched.length === 0) {
      return NextResponse.json({ ok: true, deletedCount: 0 });
    }

    // Delete from R2 BEFORE removing MongoDB documents
    await deleteR2Objects(matched.map((m) => m.r2Key));
    await items.deleteMany({ _id: { $in: matched.map((m) => m._id) } });

    return NextResponse.json({
      ok: true,
      deletedCount: matched.length,
    });
  } catch (err) {
    console.error('[POST /api/admin/items/bulk-delete]', err);
    return jsonError(getErrorMessage(err, 'Failed to bulk-delete items from storage.'), 500);
  }
}
