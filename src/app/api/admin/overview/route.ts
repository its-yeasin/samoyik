import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { users, items } = await getCollections();
    const now = new Date();

    const [totalUsers, activeUsers, totalItems, fileCount, textCount, expiredCount, bytesAgg] =
      await Promise.all([
        users.countDocuments(),
        users.countDocuments({ isActive: true }),
        items.countDocuments(),
        items.countDocuments({ kind: 'file' }),
        items.countDocuments({ kind: 'text' }),
        items.countDocuments({ expiresAt: { $ne: null, $lte: now } }),
        items
          .aggregate<{ totalBytes: number }>([
            { $group: { _id: null, totalBytes: { $sum: '$sizeBytes' } } },
          ])
          .toArray(),
      ]);

    return NextResponse.json({
      stats: {
        totalUsers,
        activeUsers,
        totalItems,
        fileCount,
        textCount,
        totalBytes: Number(bytesAgg[0]?.totalBytes ?? 0),
        expiredCount,
      },
    });
  } catch (err) {
    console.error('[GET /api/admin/overview]', err);
    return jsonError(getErrorMessage(err, 'Unable to load admin stats.'), 500);
  }
}
