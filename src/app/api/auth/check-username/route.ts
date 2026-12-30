import { NextResponse } from 'next/server';
import { getCollections } from '@/db';
import { validateUsername } from '@/lib/validation';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const raw = searchParams.get('username') ?? '';
    const check = validateUsername(raw);

    if (!check.ok) {
      return NextResponse.json({ available: false, reason: check.error });
    }

    const { users } = await getCollections();
    const existing = await users.findOne(
      { usernameLower: check.usernameLower },
      { projection: { _id: 1 } },
    );

    if (existing) {
      return NextResponse.json({ available: false, reason: 'Username is already taken.' });
    }

    return NextResponse.json({ available: true });
  } catch (err) {
    console.error('[check-username]', err);
    return NextResponse.json({ available: false, reason: 'Could not check availability.' }, { status: 500 });
  }
}
