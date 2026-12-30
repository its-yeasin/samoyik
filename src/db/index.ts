import { attachDatabasePool } from '@vercel/functions';
import { type Collection, type Db, MongoClient } from 'mongodb';

export interface UserDoc {
  _id: string;
  username: string;
  usernameLower: string;
  passwordHash: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserSessionDoc {
  _id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface ItemDoc {
  _id: string;
  userId: string;
  kind: 'file' | 'text';
  displayName: string;
  r2Key: string;
  mimeType: string;
  sizeBytes: number;
  textPreview: string | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AdminOtpDoc {
  _id: string;
  email: string;
  codeHash: string;
  attempts: number;
  expiresAt: Date;
  usedAt: Date | null;
  createdAt: Date;
}

export interface AdminSessionDoc {
  _id: string;
  email: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

export interface AppSettingsDoc {
  _id: 'global';
  defaultRetentionMinutes: number | null;
  allowUserOverride: boolean;
  updatedAt: Date;
  updatedBy: string | null;
}

export interface Collections {
  db: Db;
  users: Collection<UserDoc>;
  userSessions: Collection<UserSessionDoc>;
  items: Collection<ItemDoc>;
  adminOtps: Collection<AdminOtpDoc>;
  adminSessions: Collection<AdminSessionDoc>;
  appSettings: Collection<AppSettingsDoc>;
}

let _client: MongoClient | null = null;
let _connectPromise: Promise<MongoClient> | null = null;
let _indexPromise: Promise<void> | null = null;

function getMongoUri(): string {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error('Missing MONGODB_URI environment variable.');
  }
  return uri;
}

function resolveDbName(uri: string): string {
  const explicit = process.env.MONGODB_DB?.trim();
  if (explicit) return explicit;

  try {
    const parsed = new URL(uri);
    const pathName = parsed.pathname.replace(/^\/+/, '').trim();
    if (pathName) return decodeURIComponent(pathName);
  } catch {
    // Fallback for multi-host URIs that URL() may reject
    const match = uri.match(/mongodb(?:\+srv)?:\/\/[^/]+\/([^?]+)/i);
    if (match?.[1]) return decodeURIComponent(match[1]);
  }
  return 'samoyik';
}

export function getMongoClient(): MongoClient {
  if (!_client) {
    _client = new MongoClient(getMongoUri(), {
      maxIdleTimeMS: 10_000,
      minPoolSize: 0,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10_000,
    });
    attachDatabasePool(_client);
  }
  return _client;
}

export async function getDb(): Promise<Db> {
  const uri = getMongoUri();
  if (!_connectPromise) {
    _connectPromise = getMongoClient()
      .connect()
      .catch((err) => {
        _connectPromise = null;
        throw err;
      });
  }
  const client = await _connectPromise;
  return client.db(resolveDbName(uri));
}

export async function ensureIndexes(): Promise<void> {
  if (!_indexPromise) {
    _indexPromise = (async () => {
      const db = await getDb();
      await Promise.all([
        db.collection<UserDoc>('users').createIndexes([
          { key: { usernameLower: 1 }, name: 'users_username_lower_unique', unique: true },
          { key: { createdAt: -1 }, name: 'users_created_at_idx' },
        ]),
        db.collection<UserSessionDoc>('user_sessions').createIndexes([
          { key: { tokenHash: 1 }, name: 'user_sessions_token_hash_unique', unique: true },
          { key: { userId: 1 }, name: 'user_sessions_user_id_idx' },
          { key: { expiresAt: 1 }, name: 'user_sessions_expires_ttl_idx', expireAfterSeconds: 0 },
        ]),
        // Intentionally NO TTL index on items.expiresAt — expired items must be
        // removed from Cloudflare R2 BEFORE their MongoDB document is deleted.
        db.collection<ItemDoc>('items').createIndexes([
          { key: { r2Key: 1 }, name: 'items_r2_key_unique', unique: true },
          { key: { userId: 1, createdAt: -1 }, name: 'items_user_created_idx' },
          { key: { expiresAt: 1 }, name: 'items_expires_at_idx' },
          { key: { kind: 1 }, name: 'items_kind_idx' },
          { key: { createdAt: -1 }, name: 'items_created_at_idx' },
        ]),
        db.collection<AdminOtpDoc>('admin_otps').createIndexes([
          { key: { email: 1, createdAt: -1 }, name: 'admin_otps_email_created_idx' },
          {
            key: { expiresAt: 1 },
            name: 'admin_otps_expires_cleanup_idx',
            expireAfterSeconds: 86_400,
          },
        ]),
        db.collection<AdminSessionDoc>('admin_sessions').createIndexes([
          { key: { tokenHash: 1 }, name: 'admin_sessions_token_hash_unique', unique: true },
          { key: { expiresAt: 1 }, name: 'admin_sessions_expires_ttl_idx', expireAfterSeconds: 0 },
        ]),
      ]);
    })().catch((err) => {
      _indexPromise = null;
      throw err;
    });
  }
  return _indexPromise;
}

export async function getCollections(): Promise<Collections> {
  await ensureIndexes();
  const db = await getDb();
  return {
    db,
    users: db.collection<UserDoc>('users'),
    userSessions: db.collection<UserSessionDoc>('user_sessions'),
    items: db.collection<ItemDoc>('items'),
    adminOtps: db.collection<AdminOtpDoc>('admin_otps'),
    adminSessions: db.collection<AdminSessionDoc>('admin_sessions'),
    appSettings: db.collection<AppSettingsDoc>('app_settings'),
  };
}

export function isDuplicateKeyError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const record = err as { code?: number; cause?: { code?: number } };
  return record.code === 11000 || record.cause?.code === 11000;
}

export function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
