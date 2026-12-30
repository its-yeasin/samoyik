import { NextResponse } from 'next/server';
import { getCurrentAdmin } from '@/lib/auth';

export async function GET() {
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return NextResponse.json({ admin: null });
    }
    return NextResponse.json({ admin: { email: admin.email, expiresAt: admin.expiresAt.toISOString() } });
  } catch (err) {
    console.error('[admin/auth/me]', err);
    return NextResponse.json({ admin: null });
  }
}
