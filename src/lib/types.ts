export interface UserDTO {
  id: string;
  username: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VaultItemDTO {
  id: string;
  userId: string;
  kind: 'file' | 'text';
  displayName: string;
  mimeType: string;
  sizeBytes: number;
  textPreview: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserRow extends UserDTO {
  itemCount: number;
  totalBytes: number;
}

export interface AdminItemRow extends VaultItemDTO {
  ownerUsername: string;
  r2Key: string;
}

export interface AdminOverviewStats {
  totalUsers: number;
  activeUsers: number;
  totalItems: number;
  fileCount: number;
  textCount: number;
  totalBytes: number;
  expiredCount: number;
}

export interface RetentionSettingsDTO {
  defaultRetentionMinutes: number | null;
  allowUserOverride: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}
