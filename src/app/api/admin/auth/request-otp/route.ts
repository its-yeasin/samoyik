import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError } from '@/lib/api-utils';
import { getAllowedAdminEmails, isAllowedAdminEmail } from '@/lib/auth';
import { generateNumericOtp, hashOtp } from '@/lib/crypto';
import { sendAdminOtpEmail } from '@/lib/mailer';
import { isValidEmail } from '@/lib/validation';

const OTP_TTL_MINUTES = 10;
const COOLDOWN_MS = 30_000;
const WINDOW_MS = 15 * 60_000;
const MAX_REQUESTS_PER_WINDOW = 5;

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const rawEmail = (body as { email?: unknown }).email;
    if (!isValidEmail(rawEmail)) {
      return jsonError('Please enter a valid email address.', 400);
    }

    const email = rawEmail.trim().toLowerCase();
    const allowedEmails = getAllowedAdminEmails();
    if (allowedEmails.length === 0) {
      return jsonError('Admin login is not configured. Set ADMIN_EMAILS in your environment.', 503);
    }

    if (!isAllowedAdminEmail(email)) {
      return jsonError('This email is not authorized for admin access.', 403);
    }

    const { adminOtps } = await getCollections();

    const now = Date.now();
    const windowStart = new Date(now - WINDOW_MS);

    const recent = await adminOtps
      .find({ email, createdAt: { $gt: windowStart } }, { projection: { createdAt: 1 } })
      .sort({ createdAt: -1 })
      .toArray();

    if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
      return jsonError('Too many code requests. Please wait a few minutes and try again.', 429);
    }

    if (recent.length > 0) {
      const elapsed = now - recent[0].createdAt.getTime();
      if (elapsed < COOLDOWN_MS) {
        const waitSec = Math.ceil((COOLDOWN_MS - elapsed) / 1000);
        return jsonError(`Please wait ${waitSec}s before requesting another code.`, 429);
      }
    }

    const code = generateNumericOtp();
    const codeHash = hashOtp(email, code);
    const createdAt = new Date(now);
    const expiresAt = new Date(now + OTP_TTL_MINUTES * 60_000);
    const otpId = crypto.randomUUID();

    await adminOtps.insertOne({
      _id: otpId,
      email,
      codeHash,
      attempts: 0,
      expiresAt,
      usedAt: null,
      createdAt,
    });

    try {
      await sendAdminOtpEmail(email, code, OTP_TTL_MINUTES);
    } catch (mailErr) {
      // Remove the unsent OTP doc so the admin can retry cleanly once SMTP is fixed
      await adminOtps.deleteOne({ _id: otpId }).catch(() => undefined);
      console.error('[admin/request-otp] SMTP send error:', mailErr);
      return jsonError(
        getErrorMessage(mailErr, 'Failed to send OTP email via SMTP. Check SMTP settings.'),
        502,
      );
    }

    return NextResponse.json({
      ok: true,
      email,
      expiresMinutes: OTP_TTL_MINUTES,
      cooldownSeconds: COOLDOWN_MS / 1000,
    });
  } catch (err) {
    console.error('[POST /api/admin/auth/request-otp]', err);
    return jsonError(getErrorMessage(err, 'Unable to send OTP right now.'), 500);
  }
}
