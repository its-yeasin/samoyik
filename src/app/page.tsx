import { redirect } from 'next/navigation';
import { AuthPortal } from '@/components/AuthPortal';
import { getCurrentUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let user = null;
  try {
    user = await getCurrentUser();
  } catch {
    // Allow auth portal to render gracefully before DB env vars are configured
    user = null;
  }

  if (user) {
    redirect('/vault');
  }

  return <AuthPortal />;
}
