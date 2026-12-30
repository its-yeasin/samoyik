import { getCollections } from '@/db';
import type { RetentionSettingsDTO } from './types';
import { DEFAULT_RETENTION_MINUTES } from './validation';

const DEFAULT_SETTINGS: RetentionSettingsDTO = {
  defaultRetentionMinutes: DEFAULT_RETENTION_MINUTES,
  allowUserOverride: true,
  updatedAt: null,
  updatedBy: null,
};

export async function getAppSettings(): Promise<RetentionSettingsDTO> {
  const { appSettings } = await getCollections();
  const doc = await appSettings.findOne({ _id: 'global' });
  if (!doc) {
    return { ...DEFAULT_SETTINGS };
  }
  return {
    defaultRetentionMinutes:
      doc.defaultRetentionMinutes === null
        ? null
        : Number(doc.defaultRetentionMinutes),
    allowUserOverride: Boolean(doc.allowUserOverride),
    updatedAt: doc.updatedAt ? doc.updatedAt.toISOString() : null,
    updatedBy: doc.updatedBy ?? null,
  };
}

export async function updateAppSettings(input: {
  defaultRetentionMinutes: number | null;
  allowUserOverride: boolean;
  adminEmail: string;
}): Promise<RetentionSettingsDTO> {
  const { appSettings } = await getCollections();
  const now = new Date();
  await appSettings.updateOne(
    { _id: 'global' },
    {
      $set: {
        defaultRetentionMinutes: input.defaultRetentionMinutes,
        allowUserOverride: input.allowUserOverride,
        updatedAt: now,
        updatedBy: input.adminEmail,
      },
    },
    { upsert: true },
  );

  return {
    defaultRetentionMinutes: input.defaultRetentionMinutes,
    allowUserOverride: input.allowUserOverride,
    updatedAt: now.toISOString(),
    updatedBy: input.adminEmail,
  };
}
