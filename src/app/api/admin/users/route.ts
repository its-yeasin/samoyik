import crypto from 'node:crypto';
import type { Document } from 'mongodb';
import { NextResponse } from 'next/server';
import { escapeRegex, getCollections, type UserDoc } from '@/db';
import { getErrorMessage, jsonError, serializeUser } from '@/lib/api-utils';
import { getCurrentAdmin, isDuplicateKeyError } from '@/lib/auth';
import { hashPassword } from '@/lib/crypto';
import { validatePassword, validateUsername } from '@/lib/validation';

interface AggregatedUser extends UserDoc {
  itemCount: number;
  totalBytes: number;
}

export async function GET(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const { searchParams } = new URL(req.url);
    const q = searchParams.get('q')?.trim() ?? '';

    const { users } = await getCollections();

    const pipeline: Document[] = [];
    if (q) {
      pipeline.push({
        $match: { username: { $regex: escapeRegex(q), $options: 'i' } },
      });
    }

    pipeline.push(
      { $sort: { createdAt: -1 } },
      {
        $lookup: {
          from: 'items',
          localField: '_id',
          foreignField: 'userId',
          as: '_items',
        },
      },
      {
        $addFields: {
          itemCount: { $size: '$_items' },
          totalBytes: { $sum: '$_items.sizeBytes' },
        },
      },
      {
        $project: {
          _items: 0,
          passwordHash: 0,
        },
      },
    );

    const rows = await users.aggregate<AggregatedUser>(pipeline).toArray();

    return NextResponse.json({
      users: rows.map((row) => ({
        ...serializeUser(row),
        itemCount: Number(row.itemCount ?? 0),
        totalBytes: Number(row.totalBytes ?? 0),
      })),
    });
  } catch (err) {
    console.error('[GET /api/admin/users]', err);
    return jsonError(getErrorMessage(err, 'Unable to load users.'), 500);
  }
}

export async function POST(req: Request) {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) return jsonError('Admin authentication required.', 401);

    const body = await req.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return jsonError('Invalid JSON request body.', 400);
    }

    const { username, password, isActive } = body as {
      username?: unknown;
      password?: unknown;
      isActive?: unknown;
    };

    const usernameCheck = validateUsername(username);
    if (!usernameCheck.ok) return jsonError(usernameCheck.error, 400);

    const passwordCheck = validatePassword(password);
    if (!passwordCheck.ok) return jsonError(passwordCheck.error, 400);

    const { users } = await getCollections();

    const existing = await users.findOne(
      { usernameLower: usernameCheck.usernameLower },
      { projection: { _id: 1 } },
    );

    if (existing) {
      return jsonError('Username already exists.', 409);
    }

    const passwordHash = await hashPassword(passwordCheck.password);
    const now = new Date();
    const doc: UserDoc = {
      _id: crypto.randomUUID(),
      username: usernameCheck.username,
      usernameLower: usernameCheck.usernameLower,
      passwordHash,
      isActive: typeof isActive === 'boolean' ? isActive : true,
      createdAt: now,
      updatedAt: now,
    };

    await users.insertOne(doc);

    return NextResponse.json(
      {
        user: {
          ...serializeUser(doc),
          itemCount: 0,
          totalBytes: 0,
        },
      },
      { status: 201 },
    );
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      return jsonError('Username already exists.', 409);
    }
    console.error('[POST /api/admin/users]', err);
    return jsonError(getErrorMessage(err, 'Unable to create user.'), 500);
  }
}
