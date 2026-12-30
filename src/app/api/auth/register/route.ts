import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { getErrorMessage, jsonError, serializeUser } from '@/lib/api-utils';
import { createUserSession, isDuplicateKeyError } from '@/lib/auth';
import { hashPassword } from '@/lib/crypto';
import { validatePassword, validateUsername } from '@/lib/validation';

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const usernameCheck = validateUsername((body as { username?: unknown }).username);
    if (!usernameCheck.ok) {
      return jsonError(usernameCheck.error, 400);
    }

    const passwordCheck = validatePassword((body as { password?: unknown }).password);
    if (!passwordCheck.ok) {
      return jsonError(passwordCheck.error, 400);
    }

    const { users } = await getCollections();

    const existing = await users.findOne(
      { usernameLower: usernameCheck.usernameLower },
      { projection: { _id: 1 } },
    );

    if (existing) {
      return jsonError('That username is already taken. Please choose another.', 409);
    }

    const passwordHash = await hashPassword(passwordCheck.password);
    const now = new Date();
    const userDoc = {
      _id: crypto.randomUUID(),
      username: usernameCheck.username,
      usernameLower: usernameCheck.usernameLower,
      passwordHash,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };

    await users.insertOne(userDoc);
    await createUserSession(userDoc._id);

    return NextResponse.json({ user: serializeUser(userDoc) }, { status: 201 });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return jsonError('That username is already taken. Please choose another.', 409);
    }
    console.error('[register]', err);
    return jsonError(getErrorMessage(err, 'Unable to register right now.'), 500);
  }
}
