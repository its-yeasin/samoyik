import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError, serializeUser } from '@/lib/api-utils';
import { createUserSession } from '@/lib/auth';
import { verifyPassword } from '@/lib/crypto';
import { validateUsername } from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const rawUsername = (body as { username?: unknown }).username;
    const rawPassword = (body as { password?: unknown }).password;

    const usernameCheck = validateUsername(rawUsername);
    if (!usernameCheck.ok) {
      return jsonError('Invalid username or password.', 401);
    }

    if (typeof rawPassword !== 'string' || rawPassword.length === 0) {
      return jsonError('Invalid username or password.', 401);
    }

    const { users } = await getCollections();
    const user = await users.findOne({ usernameLower: usernameCheck.usernameLower });

    if (!user) {
      return jsonError('Invalid username or password.', 401);
    }

    const ok = await verifyPassword(rawPassword, user.passwordHash);
    if (!ok) {
      return jsonError('Invalid username or password.', 401);
    }

    if (!user.isActive) {
      return jsonError('This account has been suspended by an administrator.', 403);
    }

    await createUserSession(user._id);

    return NextResponse.json({ user: serializeUser(user) });
  } catch (err) {
    console.error('[login]', err);
    return jsonError(getErrorMessage(err, 'Unable to sign in right now.'), 500);
  }
}
