import { AdminConsole } from '@/components/AdminConsole';
import { AdminOtpLogin } from '@/components/AdminOtpLogin';
import { getCurrentAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  let admin = null;
  try {
    admin = await getCurrentAdmin();
  } catch {
    // Allow admin login page to render gracefully even before DB env vars are configured
    admin = null;
  }

  if (!admin) {
    return <AdminOtpLogin />;
  }

  return <AdminConsole adminEmail={admin.email} />;
}
