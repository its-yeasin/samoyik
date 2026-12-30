import crypto from 'node:crypto';
import { cookies } from 'next/headers';
import { getCollections, isDuplicateKeyError } from '@/db';
import { generateSessionToken, sha256Hex } from './crypto';
import { deleteR2Objects } from './r2';

export const USER_COOKIE_NAME = 'samoyik_session';
export const ADMIN_COOKIE_NAME = 'samoyik_admin_session';

const USER_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ADMIN_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface SessionUser {
  id: string;
  username: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SessionAdmin {
  email: string;
  expiresAt: Date;
}

export { isDuplicateKeyError };
export const isUniqueViolation = isDuplicateKeyError;

function getCookieOptions(expires: Date) {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires,
  };
}

export async function createUserSession(userId: string): Promise<void> {
  const { userSessions } = await getCollections();
  const rawToken = generateSessionToken();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + USER_SESSION_TTL_MS);

  await userSessions.insertOne({
    _id: crypto.randomUUID(),
    userId,
    tokenHash,
    expiresAt,
    createdAt: now,
  });

  const cookieStore = await cookies();
  cookieStore.set(USER_COOKIE_NAME, rawToken, getCookieOptions(expiresAt));
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(USER_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const { userSessions, users } = await getCollections();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const session = await userSessions.findOne({
    tokenHash,
    expiresAt: { $gt: now },
  });
  if (!session) return null;

  const user = await users.findOne({ _id: session.userId, isActive: true });
  if (!user) return null;

  return {
    id: user._id,
    username: user.username,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export async function clearUserSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(USER_COOKIE_NAME)?.value;

  if (rawToken) {
    try {
      const { userSessions } = await getCollections();
      await userSessions.deleteOne({ tokenHash: sha256Hex(rawToken) });
    } catch {
      // Always clear cookie even if DB cleanup fails
    }
  }

  cookieStore.set(USER_COOKIE_NAME, '', {
    ...getCookieOptions(new Date(0)),
    maxAge: 0,
  });
}

export async function revokeUserSessions(userId: string): Promise<void> {
  const { userSessions } = await getCollections();
  await userSessions.deleteMany({ userId });
}

export function getAllowedAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS?.trim() || process.env.ADMIN_EMAIL?.trim() || '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAllowedAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const allowed = getAllowedAdminEmails();
  return allowed.includes(normalized);
}

export async function createAdminSession(email: string): Promise<void> {
  const { adminSessions } = await getCollections();
  const rawToken = generateSessionToken();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ADMIN_SESSION_TTL_MS);

  await adminSessions.insertOne({
    _id: crypto.randomUUID(),
    email: email.trim().toLowerCase(),
    tokenHash,
    expiresAt,
    createdAt: now,
  });

  const cookieStore = await cookies();
  cookieStore.set(ADMIN_COOKIE_NAME, rawToken, getCookieOptions(expiresAt));
}

export async function getCurrentAdmin(): Promise<SessionAdmin | null> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const { adminSessions } = await getCollections();
  const tokenHash = sha256Hex(rawToken);
  const now = new Date();

  const session = await adminSessions.findOne({
    tokenHash,
    expiresAt: { $gt: now },
  });
  if (!session) return null;

  return {
    email: session.email,
    expiresAt: session.expiresAt,
  };
}

export async function clearAdminSession(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;

  if (rawToken) {
    try {
      const { adminSessions } = await getCollections();
      await adminSessions.deleteOne({ tokenHash: sha256Hex(rawToken) });
    } catch {
      // Always clear cookie even if DB cleanup fails
    }
  }

  cookieStore.set(ADMIN_COOKIE_NAME, '', {
    ...getCookieOptions(new Date(0)),
    maxAge: 0,
  });
}

/**
 * Deletes expired items from R2 FIRST, then removes their documents from MongoDB.
 * If R2 deletion fails, MongoDB documents are preserved so no orphan objects remain.
 */
export async function purgeExpiredItems(
  userId?: string,
): Promise<{ purgedCount: number; freedBytes: number }> {
  const { items } = await getCollections();
  const now = new Date();

  const filter = userId
    ? { userId, expiresAt: { $ne: null, $lte: now } }
    : { expiresAt: { $ne: null, $lte: now } };

  const expired = await items
    .find(filter, { projection: { _id: 1, r2Key: 1, sizeBytes: 1 } })
    .toArray();

  if (expired.length === 0) {
    return { purgedCount: 0, freedBytes: 0 };
  }

  await deleteR2Objects(expired.map((doc) => doc.r2Key));

  const ids = expired.map((doc) => doc._id);
  await items.deleteMany({ _id: { $in: ids } });

  const freedBytes = expired.reduce((sum, doc) => sum + Number(doc.sizeBytes ?? 0), 0);
  return { purgedCount: expired.length, freedBytes };
}
