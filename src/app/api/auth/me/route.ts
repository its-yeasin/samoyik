import { NextResponse } from 'next/server';
import { serializeUser } from '@/lib/api-utils';
import { getCurrentUser } from '@/lib/auth';

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null });
    }
    return NextResponse.json({ user: serializeUser(user) });
  } catch (err) {
    console.error('[auth/me]', err);
    return NextResponse.json({ user: null });
  }
}
