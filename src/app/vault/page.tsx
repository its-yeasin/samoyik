import { redirect } from 'next/navigation';
import { VaultWorkspace } from '@/components/VaultWorkspace';
import { getCollections } from '@/db';
import { serializeItem, serializeUser } from '@/lib/api-utils';
import { getCurrentUser, purgeExpiredItems } from '@/lib/auth';
import { getAppSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export default async function VaultPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/');
  }

  try {
    await purgeExpiredItems(user.id);
  } catch {
    // Non-fatal during initial page render
  }

  const [{ items }, retentionSettings] = await Promise.all([
    getCollections(),
    getAppSettings(),
  ]);
  const rows = await items
    .find({ userId: user.id })
    .sort({ createdAt: -1 })
    .toArray();

  const serialized = rows.map(serializeItem);
  const stats = {
    count: serialized.length,
    fileCount: serialized.filter((i) => i.kind === 'file').length,
    textCount: serialized.filter((i) => i.kind === 'text').length,
    totalBytes: serialized.reduce((sum, i) => sum + i.sizeBytes, 0),
  };

  return (
    <VaultWorkspace
      initialUser={serializeUser(user)}
      initialItems={serialized}
      initialStats={stats}
      retentionSettings={retentionSettings}
    />
  );
}
