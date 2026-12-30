import { NextResponse } from 'next/server';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { purgeExpiredItems } from '@/lib/auth';
import { timingSafeStringEqual } from '@/lib/crypto';

export async function GET(req: Request) {
  try {
    const secret = process.env.CRON_SECRET?.trim();
    if (secret) {
      const authHeader = req.headers.get('authorization') ?? '';
      const expected = `Bearer ${secret}`;
      if (!timingSafeStringEqual(authHeader, expected)) {
        return jsonError('Unauthorized cron request.', 401);
      }
    }

    const result = await purgeExpiredItems();
    return NextResponse.json({
      ok: true,
      ranAt: new Date().toISOString(),
      ...result,
    });
  } catch (err) {
    console.error('[GET /api/cron/cleanup]', err);
    return jsonError(getErrorMessage(err, 'Expired cleanup failed.'), 500);
  }
}
