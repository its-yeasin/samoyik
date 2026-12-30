import type { Document } from 'mongodb';
import { NextResponse } from 'next/server';
import { escapeRegex, getCollections, type ItemDoc } from '@/db';
import { getErrorMessage, jsonError, serializeItem } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { isUuid } from '@/lib/validation';

interface AggregatedItem extends ItemDoc {
  ownerUsername: string;
}

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q')?.trim() ?? '';
    const userId = searchParams.get('userId')?.trim() ?? '';
    const kind = searchParams.get('kind')?.trim() ?? 'all';
    const status = searchParams.get('status')?.trim() ?? 'all';

    const { items } = await getCollections();
    const now = new Date();

    const preMatch: Document = {};
    if (userId && isUuid(userId)) {
      preMatch.userId = userId;
    }
    if (kind === 'file' || kind === 'text') {
      preMatch.kind = kind;
    }
    if (status === 'expired') {
      preMatch.expiresAt = { $ne: null, $lte: now };
    } else if (status === 'active') {
      preMatch.$or = [{ expiresAt: null }, { expiresAt: { $gt: now } }];
    }

    const pipeline: Document[] = [];
    if (Object.keys(preMatch).length > 0) {
      pipeline.push({ $match: preMatch });
    }

    pipeline.push(
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: 'users',
          localField: 'userId',
          foreignField: '_id',
          as: '_owner',
        },
      },
      {
        $addFields: {
          ownerUsername: {
            $ifNull: [{ $arrayElemAt: ['$_owner.username', 0] }, 'unknown'],
          },
        },
      },
      {
        $project: {
          _owner: 0,
        },
      },
    );

    if (q) {
      const regex = escapeRegex(q);
      pipeline.push({
        $match: {
          $or: [
            { displayName: { $regex: regex, $options: 'i' } },
            { textPreview: { $regex: regex, $options: 'i' } },
            { ownerUsername: { $regex: regex, $options: 'i' } },
          ],
        },
      });
    }

    const rows = await items.aggregate<AggregatedItem>(pipeline).toArray();

    return NextResponse.json({
      items: rows.map((row) => ({
        ...serializeItem(row),
        ownerUsername: row.ownerUsername,
        r2Key: row.r2Key,
      })),
    });
  } catch (err) {
    console.error('[GET /api/admin/items]', err);
    return jsonError(getErrorMessage(err, 'Unable to load items.'), 500);
  }
}
