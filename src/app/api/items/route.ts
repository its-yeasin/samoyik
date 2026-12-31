import { waitUntil } from '@vercel/functions';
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

    // Purge expired items in the background so vault listing stays snappy
    waitUntil(
      purgeExpiredItems(user.id).catch((purgeErr) => {
        console.warn('[items] background purge skipped:', getErrorMessage(purgeErr));
      }),
    );

    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q')?.trim() ?? '';
    const kind = searchParams.get('kind')?.trim() ?? 'all';

    const { items } = await getCollections();
    const now = new Date();
    const activeFilter: Filter<ItemDoc> = {
      userId: user.id,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    };

    const allUserRows = await items
      .find(activeFilter)
      .sort({ createdAt: -1 })
      .toArray();

    const totalBytes = allUserRows.reduce((sum, row) => sum + Number(row.sizeBytes), 0);
    const fileCount = allUserRows.filter((row) => row.kind === 'file').length;
    const textCount = allUserRows.filter((row) => row.kind === 'text').length;

    let filteredRows = allUserRows;
    if (q || kind === 'file' || kind === 'text') {
      const andClauses: Filter<ItemDoc>[] = [activeFilter];
      if (kind === 'file' || kind === 'text') {
        andClauses.push({ kind });
      }
      if (q) {
        const regex = new RegExp(escapeRegex(q), 'i');
        andClauses.push({ $or: [{ displayName: regex }, { textPreview: regex }] });
      }
      filteredRows = await items.find({ $and: andClauses }).sort({ createdAt: -1 }).toArray();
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
