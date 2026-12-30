import crypto from 'node:crypto';
import {
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { buildContentDisposition, slugifyForKey } from './validation';

let _client: S3Client | null = null;

function getR2Endpoint(): string {
  const explicit = process.env.R2_ENDPOINT?.trim();
  if (explicit) return explicit;
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  if (!accountId) {
    throw new Error('Missing R2_ACCOUNT_ID (or R2_ENDPOINT) environment variable.');
  }
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

export function getR2Bucket(): string {
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  if (!bucket) {
    throw new Error('Missing R2_BUCKET_NAME environment variable.');
  }
  return bucket;
}

export function isR2Configured(): boolean {
  return Boolean(
    (process.env.R2_ENDPOINT?.trim() || process.env.R2_ACCOUNT_ID?.trim()) &&
      process.env.R2_ACCESS_KEY_ID?.trim() &&
      process.env.R2_SECRET_ACCESS_KEY?.trim() &&
      process.env.R2_BUCKET_NAME?.trim(),
  );
}

export function getR2Client(): S3Client {
  if (!_client) {
    const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
    if (!accessKeyId || !secretAccessKey) {
      throw new Error('Missing R2_ACCESS_KEY_ID or R2_SECRET_ACCESS_KEY environment variable.');
    }
    _client = new S3Client({
      region: 'auto',
      endpoint: getR2Endpoint(),
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      // R2 presigned PUT URLs work more reliably without forced CRC32 checksum headers
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return _client;
}

export function buildR2Key(userId: string, filename: string): string {
  const slug = slugifyForKey(filename);
  return `uploads/${userId}/${crypto.randomUUID()}-${slug}`;
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 900,
): Promise<string> {
  const cmd = new PutObjectCommand({
    Bucket: getR2Bucket(),
    Key: key,
    ContentType: contentType || 'application/octet-stream',
  });
  return getSignedUrl(getR2Client(), cmd, { expiresIn: expiresInSeconds });
}

export async function createPresignedGetUrl(
  key: string,
  downloadFilename: string,
  expiresInSeconds = 300,
): Promise<string> {
  const cmd = new GetObjectCommand({
    Bucket: getR2Bucket(),
    Key: key,
    ResponseContentDisposition: buildContentDisposition(downloadFilename),
  });
  return getSignedUrl(getR2Client(), cmd, { expiresIn: expiresInSeconds });
}

export async function putR2Object(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType: string,
): Promise<void> {
  const payload = typeof body === 'string' ? Buffer.from(body, 'utf8') : body;
  await getR2Client().send(
    new PutObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
      Body: payload,
      ContentType: contentType || 'application/octet-stream',
      ContentLength: payload.byteLength,
    }),
  );
}

export async function headR2Object(
  key: string,
): Promise<{ contentLength: number; contentType: string | null } | null> {
  try {
    const res = await getR2Client().send(
      new HeadObjectCommand({
        Bucket: getR2Bucket(),
        Key: key,
      }),
    );
    return {
      contentLength: Number(res.ContentLength ?? 0),
      contentType: res.ContentType ?? null,
    };
  } catch (err: unknown) {
    const status = (err as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    const name = (err as { name?: string })?.name;
    if (status === 404 || name === 'NotFound' || name === 'NoSuchKey') {
      return null;
    }
    throw err;
  }
}

export async function getR2ObjectText(key: string, maxBytes = 2_000_000): Promise<string> {
  const res = await getR2Client().send(
    new GetObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
    }),
  );
  if (!res.Body) {
    return '';
  }
  const bytes = await res.Body.transformToByteArray();
  if (bytes.byteLength > maxBytes) {
    throw new Error('Text object exceeds maximum previewable size (2 MB). Download it instead.');
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

export async function deleteR2Object(key: string): Promise<void> {
  await getR2Client().send(
    new DeleteObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
    }),
  );
}

/**
 * Deletes keys from R2 in batches of 1000.
 * Throws if R2 reports any deletion error so callers never delete DB rows
 * while leaving orphaned objects in the bucket.
 */
export async function deleteR2Objects(keys: string[]): Promise<void> {
  const uniqueKeys = Array.from(new Set(keys.filter(Boolean)));
  if (uniqueKeys.length === 0) return;

  const client = getR2Client();
  const bucket = getR2Bucket();

  for (let i = 0; i < uniqueKeys.length; i += 1000) {
    const batch = uniqueKeys.slice(i, i + 1000);
    const res = await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: batch.map((Key) => ({ Key })),
          Quiet: true,
        },
      }),
    );

    if (res.Errors && res.Errors.length > 0) {
      const summary = res.Errors.slice(0, 3)
        .map((e) => `${e.Key ?? 'unknown'}: ${e.Message ?? e.Code ?? 'error'}`)
        .join('; ');
      throw new Error(`Failed to delete ${res.Errors.length} object(s) from R2: ${summary}`);
    }
  }
}
