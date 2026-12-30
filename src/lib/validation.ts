const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const TTL_PRESETS = ['30m', '1h', '6h', '24h', '3d', '7d', '14d', '30d', 'never'] as const;
export type TtlPreset = (typeof TTL_PRESETS)[number];

export const MIN_RETENTION_MINUTES = 5;
export const MAX_RETENTION_MINUTES = 365 * 24 * 60; // 525600 (1 year)
export const DEFAULT_RETENTION_MINUTES = 7 * 24 * 60; // 10080 (7 days)

export const SERVER_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MB (under Vercel 4.5 MB limit)
export const MAX_TEXT_BYTES = 2 * 1024 * 1024; // 2 MB text note limit
export const MAX_FILE_BYTES = 500 * 1024 * 1024; // 500 MB direct R2 upload limit

export type UsernameValidationResult =
  | { ok: true; username: string; usernameLower: string }
  | { ok: false; error: string };

export function validateUsername(raw: unknown): UsernameValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Username is required.' };
  }
  const username = raw.trim();
  if (username.length < 2) {
    return { ok: false, error: 'Username must be at least 2 characters.' };
  }
  if (username.length > 32) {
    return { ok: false, error: 'Username must be 32 characters or fewer.' };
  }
  if (CONTROL_CHAR_REGEX.test(username)) {
    return { ok: false, error: 'Username cannot contain control characters.' };
  }
  return {
    ok: true,
    username,
    usernameLower: username.toLowerCase(),
  };
}

export type PasswordValidationResult =
  | { ok: true; password: string }
  | { ok: false; error: string };

/**
 * Intentionally allows ANY characters (spaces, symbols, unicode) and NEVER trims.
 * Minimum 3 characters, maximum 256 characters.
 */
export function validatePassword(raw: unknown): PasswordValidationResult {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Password is required.' };
  }
  if (raw.length < 3) {
    return { ok: false, error: 'Password must be at least 3 characters.' };
  }
  if (raw.length > 256) {
    return { ok: false, error: 'Password must be 256 characters or fewer.' };
  }
  return { ok: true, password: raw };
}

export function isValidEmail(raw: unknown): raw is string {
  return typeof raw === 'string' && EMAIL_REGEX.test(raw.trim());
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

export function sanitizeFilename(raw: string): string {
  if (!raw || typeof raw !== 'string') return 'file';
  // Strip any directory components first
  const base = raw.split(/[/\\]/).pop() ?? raw;
  const cleaned = base
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/["<>:|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return 'file';
  }

  if (cleaned.length <= 180) {
    return cleaned;
  }

  const lastDot = cleaned.lastIndexOf('.');
  if (lastDot > 0 && cleaned.length - lastDot <= 16) {
    const ext = cleaned.slice(lastDot);
    return cleaned.slice(0, 180 - ext.length).trimEnd() + ext;
  }
  return cleaned.slice(0, 180).trimEnd();
}

export function buildContentDisposition(filename: string): string {
  const safe = sanitizeFilename(filename);
  const asciiFallback = safe
    .replace(/[^\x20-\x7E]/g, '_')
    .replace(/["\\]/g, '_')
    .trim() || 'download';
  const encoded = encodeURIComponent(safe).replace(
    /['()*]/g,
    (ch) => '%' + ch.charCodeAt(0).toString(16).toUpperCase(),
  );
  return `attachment; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function buildTextFilename(title?: string | null, now: Date = new Date()): string {
  const trimmed = title?.trim() ?? '';
  if (!trimmed) {
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp =
      `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}` +
      `-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
    return `note-${stamp}.txt`;
  }

  const safe = sanitizeFilename(trimmed);
  if (safe === 'file') {
    return buildTextFilename('', now);
  }
  const hasExt = /\.[a-zA-Z0-9]{1,10}$/.test(safe);
  return hasExt ? safe : `${safe}.txt`;
}

export function slugifyForKey(filename: string): string {
  const safe = sanitizeFilename(filename);
  const slug = safe
    .normalize('NFKD')
    .replace(/[^\x00-\x7F]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.-]+|[.-]+$/g, '');
  return (slug || 'file').slice(0, 80);
}

export function buildTextPreview(content: string, maxLength = 320): string {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  if (normalized.length <= maxLength) return normalized;
  return normalized.slice(0, maxLength).trimEnd() + '…';
}

export function resolveExpiresAt(
  input?: string | null,
  now: Date = new Date(),
  defaultPreset: TtlPreset = '7d',
): Date | null {
  const value = input === undefined ? defaultPreset : input;
  if (value === null || value === '' || value === 'never') {
    if (value === '' && input === undefined) {
      return resolveExpiresAt(defaultPreset, now, defaultPreset);
    }
    if (value === 'never' || value === null) return null;
    return resolveExpiresAt(defaultPreset, now, defaultPreset);
  }

  const ms = now.getTime();
  switch (value) {
    case '30m':
      return new Date(ms + 30 * 60 * 1000);
    case '1h':
      return new Date(ms + 60 * 60 * 1000);
    case '6h':
      return new Date(ms + 6 * 60 * 60 * 1000);
    case '24h':
      return new Date(ms + 24 * 60 * 60 * 1000);
    case '3d':
      return new Date(ms + 3 * 24 * 60 * 60 * 1000);
    case '7d':
      return new Date(ms + 7 * 24 * 60 * 60 * 1000);
    case '14d':
      return new Date(ms + 14 * 24 * 60 * 60 * 1000);
    case '30d':
      return new Date(ms + 30 * 24 * 60 * 60 * 1000);
    default: {
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) {
        return null;
      }
      return parsed;
    }
  }
}

export type RetentionValidationResult =
  | { ok: true; minutes: number | null }
  | { ok: false; error: string };

export function validateRetentionMinutes(raw: unknown): RetentionValidationResult {
  if (raw === null) {
    return { ok: true, minutes: null };
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw) || !Number.isInteger(raw)) {
    return { ok: false, error: 'Retention duration must be a whole number of minutes or null (No expiry).' };
  }
  if (raw < MIN_RETENTION_MINUTES) {
    return { ok: false, error: `Minimum retention duration is ${MIN_RETENTION_MINUTES} minutes.` };
  }
  if (raw > MAX_RETENTION_MINUTES) {
    return { ok: false, error: 'Maximum retention duration is 365 days (525,600 minutes).' };
  }
  return { ok: true, minutes: raw };
}

export function formatRetentionLabel(minutes: number | null): string {
  if (minutes === null) return 'No expiry';
  if (minutes % (24 * 60) === 0) {
    const days = minutes / (24 * 60);
    return `${days} day${days === 1 ? '' : 's'}`;
  }
  if (minutes % 60 === 0) {
    const hours = minutes / 60;
    return `${hours} hour${hours === 1 ? '' : 's'}`;
  }
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

export function resolveItemExpiresAt(
  requestedTtl: string | null | undefined,
  settings: { defaultRetentionMinutes: number | null; allowUserOverride: boolean },
  now: Date = new Date(),
  isAdmin = false,
): Date | null {
  const mustUseDefault =
    (!isAdmin && !settings.allowUserOverride) ||
    requestedTtl === undefined ||
    requestedTtl === '' ||
    requestedTtl === 'default';

  if (mustUseDefault) {
    if (settings.defaultRetentionMinutes === null) return null;
    return new Date(now.getTime() + settings.defaultRetentionMinutes * 60_000);
  }

  return resolveExpiresAt(requestedTtl, now);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unitIdx = 0;
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024;
    unitIdx += 1;
  }
  const decimals = unitIdx === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${Number(value.toFixed(decimals))} ${units[unitIdx]}`;
}

export function formatTimeRemaining(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): { label: string; tone: 'muted' | 'ok' | 'warn' | 'expired' } {
  if (!expiresAt) {
    return { label: 'No expiry', tone: 'muted' };
  }
  const target = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
  const diffMs = target.getTime() - now.getTime();
  if (diffMs <= 0) {
    return { label: 'Expired', tone: 'expired' };
  }

  const totalMinutes = Math.floor(diffMs / 60_000);
  const totalHours = Math.floor(totalMinutes / 60);
  const days = Math.floor(totalHours / 24);

  if (days >= 2) {
    return { label: `${days}d left`, tone: 'ok' };
  }
  if (totalHours >= 6) {
    return { label: `${totalHours}h left`, tone: totalHours < 24 ? 'warn' : 'ok' };
  }
  if (totalHours >= 1) {
    const mins = totalMinutes % 60;
    return { label: mins > 0 ? `${totalHours}h ${mins}m` : `${totalHours}h left`, tone: 'warn' };
  }
  return { label: `${Math.max(1, totalMinutes)}m left`, tone: 'warn' };
}

export function getFileStamp(displayName: string, kind: 'file' | 'text'): string {
  if (kind === 'text') {
    const ext = displayName.includes('.') ? displayName.split('.').pop() : 'txt';
    const clean = (ext ?? 'txt').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    return clean || 'TXT';
  }
  const lastDot = displayName.lastIndexOf('.');
  if (lastDot > 0 && lastDot < displayName.length - 1) {
    const ext = displayName.slice(lastDot + 1).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
    if (ext) return ext;
  }
  return 'BIN';
}

export function formatShortDate(input: string | Date): string {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
