import { waitUntil } from '@vercel/functions';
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

  // Trigger expired item cleanup in the background so navigation stays instant
  waitUntil(
    purgeExpiredItems(user.id).catch((err) => {
      console.warn('[vault] background purge skipped:', err);
    }),
  );

  const now = new Date();
  const [{ items }, retentionSettings] = await Promise.all([
    getCollections(),
    getAppSettings(),
  ]);
  const rows = await items
    .find({
      userId: user.id,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    })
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
