import type { Filter } from 'mongodb';
import { NextResponse } from 'next/server';
import { escapeRegex, getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentUser, purgeExpiredItems } from '@/lib/auth';

export async function GET(req: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return jsonError('Unauthorized. Please sign in.', 401);
    }

    // Best-effort lazy purge of expired items for this user
    try {
      await purgeExpiredItems(user.id);
    } catch (purgeErr) {
      console.warn('[items] lazy purge skipped:', getErrorMessage(purgeErr));
    }

    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q')?.trim() ?? '';
    const kind = searchParams.get('kind')?.trim() ?? 'all';

    const { items } = await getCollections();

    const allUserRows = await items
      .find({ userId: user.id })
      .sort({ createdAt: -1 })
      .toArray();

    const totalBytes = allUserRows.reduce((sum, row) => sum + Number(row.sizeBytes), 0);
    const fileCount = allUserRows.filter((row) => row.kind === 'file').length;
    const textCount = allUserRows.filter((row) => row.kind === 'text').length;

    let filteredRows = allUserRows;
    if (q || kind === 'file' || kind === 'text') {
      const filter: Filter<ItemDoc> = { userId: user.id };
      if (kind === 'file' || kind === 'text') {
        filter.kind = kind;
      }
      if (q) {
        const regex = new RegExp(escapeRegex(q), 'i');
        filter.$or = [{ displayName: regex }, { textPreview: regex }];
      }
      filteredRows = await items.find(filter).sort({ createdAt: -1 }).toArray();
    }

    return NextResponse.json({
      items: filteredRows.map(serializeItem),
      stats: {
        count: allUserRows.length,
        fileCount,
        textCount,
        totalBytes,
      },
    });
  } catch (err) {
    console.error('[GET /api/items]', err);
    return jsonError(getErrorMessage(err, 'Unable to load your vault.'), 500);
  }
}
