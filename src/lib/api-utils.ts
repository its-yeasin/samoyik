import { NextResponse } from 'next/server';
import type { ItemDoc, UserDoc } from '@/db';
import type { UserDTO, VaultItemDTO } from './types';

export function jsonError(message: string, status = 400): NextResponse {
  return NextResponse.json({ error: message }, { status });
}

export function getErrorMessage(err: unknown, fallback = 'An unexpected error occurred.'): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

export function serializeUser(
  user: Pick<UserDoc, 'username' | 'isActive' | 'createdAt' | 'updatedAt'> & {
    _id?: string;
    id?: string;
  },
): UserDTO {
  return {
    id: user._id ?? user.id ?? '',
    username: user.username,
    isActive: user.isActive,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}

export function serializeItem(
  item: Pick<
    ItemDoc,
    'userId' | 'kind' | 'displayName' | 'mimeType' | 'sizeBytes' | 'textPreview' | 'expiresAt' | 'createdAt' | 'updatedAt'
  > & {
    _id?: string;
    id?: string;
  },
): VaultItemDTO {
  return {
    id: item._id ?? item.id ?? '',
    userId: item.userId,
    kind: item.kind === 'text' ? 'text' : 'file',
    displayName: item.displayName,
    mimeType: item.mimeType,
    sizeBytes: Number(item.sizeBytes),
    textPreview: item.textPreview,
    expiresAt: item.expiresAt ? item.expiresAt.toISOString() : null,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
