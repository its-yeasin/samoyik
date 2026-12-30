import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { createAdminSession, isAllowedAdminEmail } from '@/lib/auth';
import { verifyOtpHash } from '@/lib/crypto';
import { isValidEmail } from '@/lib/validation';

const MAX_ATTEMPTS = 5;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const rawEmail = (body as { email?: unknown }).email;
    const rawCode = (body as { code?: unknown }).code;

    if (!isValidEmail(rawEmail)) {
      return jsonError('Please enter a valid email address.', 400);
    }

    const email = rawEmail.trim().toLowerCase();
    const code = typeof rawCode === 'string' ? rawCode.replace(/\s+/g, '') : '';

    if (!/^\d{6}$/.test(code)) {
      return jsonError('Please enter the 6-digit verification code.', 400);
    }

    if (!isAllowedAdminEmail(email)) {
      return jsonError('This email is not authorized for admin access.', 403);
    }

    const { adminOtps } = await getCollections();
    const now = new Date();

    const otp = await adminOtps.findOne(
      {
        email,
        usedAt: null,
        expiresAt: { $gt: now },
      },
      { sort: { createdAt: -1 } },
    );

    if (!otp) {
      return jsonError('No active verification code found. Please request a new code.', 401);
    }

    if (otp.attempts >= MAX_ATTEMPTS) {
      return jsonError('Too many failed attempts. Please request a new code.', 429);
    }

    const isMatch = verifyOtpHash(email, code, otp.codeHash);
    if (!isMatch) {
      const nextAttempts = otp.attempts + 1;
      await adminOtps.updateOne({ _id: otp._id }, { $set: { attempts: nextAttempts } });
      const remaining = Math.max(0, MAX_ATTEMPTS - nextAttempts);
      return jsonError(
        remaining > 0
          ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
          : 'Too many failed attempts. Please request a new code.',
        401,
      );
    }

    await adminOtps.updateOne({ _id: otp._id }, { $set: { usedAt: now } });
    await createAdminSession(email);

    return NextResponse.json({
      ok: true,
      admin: { email },
    });
  } catch (err) {
    console.error('[POST /api/admin/auth/verify-otp]', err);
    return jsonError(getErrorMessage(err, 'Unable to verify code.'), 500);
  }
}
