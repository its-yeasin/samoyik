import { NextResponse } from 'next/server';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin, purgeExpiredItems } from '@/lib/auth';

export async function POST() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const result = await purgeExpiredItems();
    return NextResponse.json({
      ok: true,
      ...result,
    });
  } catch (err) {
    console.error('[POST /api/admin/purge-expired]', err);
    return jsonError(getErrorMessage(err, 'Failed to purge expired items from storage.'), 500);
  }
}
