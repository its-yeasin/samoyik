import { NextResponse } from 'next/server';
import { getCollections, type UserDoc } from '@/db';
import { getErrorMessage, jsonError, serializeUser } from '@/lib/api-utils';
import { getCurrentAdmin, isDuplicateKeyError, revokeUserSessions } from '@/lib/auth';
import { hashPassword } from '@/lib/crypto';
import { deleteR2Objects } from '@/lib/r2';
import { isUuid, validatePassword, validateUsername } from '@/lib/validation';

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { id } = await context.params;
    if (!isUuid(id)) return jsonError('Invalid user ID.', 400);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { users } = await getCollections();
    const existingUser = await users.findOne({ _id: id });
    if (!existingUser) {
      return jsonError('User not found.', 404);
    }

    const updates: Partial<UserDoc> = { updatedAt: new Date() };
    let shouldRevokeSessions = false;

    if ('username' in body && (body as { username?: unknown }).username !== undefined) {
      const check = validateUsername((body as { username?: unknown }).username);
      if (!check.ok) return jsonError(check.error, 400);

      const conflict = await users.findOne(
        { usernameLower: check.usernameLower, _id: { $ne: id } },
        { projection: { _id: 1 } },
      );

      if (conflict) {
        return jsonError('That username is already taken by another user.', 409);
      }

      updates.username = check.username;
      updates.usernameLower = check.usernameLower;
    }

    if (
      'password' in body &&
      typeof (body as { password?: unknown }).password === 'string' &&
      (body as { password: string }).password.length > 0
    ) {
      const pwCheck = validatePassword((body as { password: string }).password);
      if (!pwCheck.ok) return jsonError(pwCheck.error, 400);
      updates.passwordHash = await hashPassword(pwCheck.password);
      shouldRevokeSessions = true;
    }

    if ('isActive' in body && typeof (body as { isActive?: unknown }).isActive === 'boolean') {
      const nextActive = (body as { isActive: boolean }).isActive;
      updates.isActive = nextActive;
      if (!nextActive) {
        shouldRevokeSessions = true;
      }
    }

    const updated = await users.findOneAndUpdate(
      { _id: id },
      { $set: updates },
      { returnDocument: 'after' },
    );

    if (!updated) {
      return jsonError('User not found.', 404);
    }

    if (shouldRevokeSessions) {
      await revokeUserSessions(id);
    }

    return NextResponse.json({ user: serializeUser(updated) });
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return jsonError('That username is already taken by another user.', 409);
    }
    console.error('[PATCH /api/admin/users/[id]]', err);
    return jsonError(getErrorMessage(err, 'Unable to update user.'), 500);
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { id } = await context.params;
    if (!isUuid(id)) return jsonError('Invalid user ID.', 400);

    const { users, items, userSessions } = await getCollections();
    const existingUser = await users.findOne({ _id: id }, { projection: { _id: 1 } });
    if (!existingUser) {
      return jsonError('User not found.', 404);
    }

    const userItems = await items
      .find({ userId: id }, { projection: { _id: 1, r2Key: 1 } })
      .toArray();

    // MUST remove all user objects from R2 BEFORE deleting documents
    if (userItems.length > 0) {
      await deleteR2Objects(userItems.map((i) => i.r2Key));
    }

    await Promise.all([
      items.deleteMany({ userId: id }),
      userSessions.deleteMany({ userId: id }),
    ]);
    await users.deleteOne({ _id: id });

    return NextResponse.json({
      ok: true,
      deletedUserId: id,
      deletedItemsCount: userItems.length,
    });
  } catch (err) {
    console.error('[DELETE /api/admin/users/[id]]', err);
    return jsonError(getErrorMessage(err, 'Failed to delete user and their stored files.'), 500);
  }
}
