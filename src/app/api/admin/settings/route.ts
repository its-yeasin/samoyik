import { NextResponse } from 'next/server';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getCurrentAdmin } from '@/lib/auth';
import { getAppSettings, updateAppSettings } from '@/lib/settings';
import { validateRetentionMinutes } from '@/lib/validation';

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const settings = await getAppSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    console.error('[GET /api/admin/settings]', err);
    return jsonError(getErrorMessage(err, 'Unable to load retention settings.'), 500);
  }
}

export async function PATCH(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const current = await getAppSettings();
    let defaultRetentionMinutes = current.defaultRetentionMinutes;
    let allowUserOverride = current.allowUserOverride;

    if ('defaultRetentionMinutes' in body) {
      const check = validateRetentionMinutes(
        (body as { defaultRetentionMinutes?: unknown }).defaultRetentionMinutes,
      );
      if (!check.ok) {
        return jsonError(check.error, 400);
      }
      defaultRetentionMinutes = check.minutes;
    }

    if ('allowUserOverride' in body) {
      const rawOverride = (body as { allowUserOverride?: unknown }).allowUserOverride;
      if (typeof rawOverride !== 'boolean') {
        return jsonError('allowUserOverride must be a boolean.', 400);
      }
      allowUserOverride = rawOverride;
    }

    const settings = await updateAppSettings({
      defaultRetentionMinutes,
      allowUserOverride,
      adminEmail: admin.email,
    });

    return NextResponse.json({ settings });
  } catch (err) {
    console.error('[PATCH /api/admin/settings]', err);
    return jsonError(getErrorMessage(err, 'Unable to save retention settings.'), 500);
  }
}
