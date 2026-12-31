'use client';

import {
  Clock,
  Download,
  Edit3,
  Files,
  FileText,
  FolderOpen,
  Loader2,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadFileWithFallback } from '@/lib/client-upload';
import type {
  AdminItemRow,
  AdminOverviewStats,
  AdminUserRow,
  RetentionSettingsDTO,
} from '@/lib/types';
import {
  DEFAULT_RETENTION_MINUTES,
  formatBytes,
  formatRetentionLabel,
  formatShortDate,
  formatTimeRemaining,
  getFileStamp,
  MAX_RETENTION_MINUTES,
  MIN_RETENTION_MINUTES,
} from '@/lib/validation';
import { BrandMark } from './BrandMark';
import { useToast } from './ToastProvider';

type DurationUnit = 'minutes' | 'hours' | 'days';

const RETENTION_PRESETS: Array<{ label: string; minutes: number | null }> = [
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '6h', minutes: 6 * 60 },
  { label: '24h', minutes: 24 * 60 },
  { label: '3d', minutes: 3 * 24 * 60 },
  { label: '7d', minutes: 7 * 24 * 60 },
  { label: '14d', minutes: 14 * 24 * 60 },
  { label: '30d', minutes: 30 * 24 * 60 },
  { label: 'No expiry', minutes: null },
];

const TTL_OPTIONS = [
  { value: '30m', label: '30 minutes' },
  { value: '1h', label: '1 hour' },
  { value: '6h', label: '6 hours' },
  { value: '24h', label: '24 hours' },
  { value: '3d', label: '3 days' },
  { value: '7d', label: '7 days' },
  { value: '14d', label: '14 days' },
  { value: '30d', label: '30 days' },
  { value: 'never', label: 'No expiry' },
];

function minutesToForm(minutes: number | null): {
  neverExpires: boolean;
  value: string;
  unit: DurationUnit;
} {
  if (minutes === null) {
    return { neverExpires: true, value: '7', unit: 'days' };
  }
  if (minutes % (24 * 60) === 0) {
    return { neverExpires: false, value: String(minutes / (24 * 60)), unit: 'days' };
  }
  if (minutes % 60 === 0) {
    return { neverExpires: false, value: String(minutes / 60), unit: 'hours' };
  }
  return { neverExpires: false, value: String(minutes), unit: 'minutes' };
}

function formToMinutes(
  neverExpires: boolean,
  value: string,
  unit: DurationUnit,
): number | null | 'invalid' {
  if (neverExpires) return null;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 'invalid';
  const multiplier = unit === 'days' ? 24 * 60 : unit === 'hours' ? 60 : 1;
  const total = Math.round(parsed * multiplier);
  if (total < MIN_RETENTION_MINUTES || total > MAX_RETENTION_MINUTES) return 'invalid';
  return total;
}

export function AdminConsole({ adminEmail }: { adminEmail: string }) {
  const toast = useToast();
  const [tab, setTab] = useState<'users' | 'items' | 'settings'>('users');
  const [stats, setStats] = useState<AdminOverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [items, setItems] = useState<AdminItemRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [purging, setPurging] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Retention settings state
  const [settings, setSettings] = useState<RetentionSettingsDTO>({
    defaultRetentionMinutes: DEFAULT_RETENTION_MINUTES,
    allowUserOverride: true,
    updatedAt: null,
    updatedBy: null,
  });
  const [neverExpires, setNeverExpires] = useState(false);
  const [durationValue, setDurationValue] = useState('7');
  const [durationUnit, setDurationUnit] = useState<DurationUnit>('days');
  const [allowUserOverride, setAllowUserOverride] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [previewAnchorMs] = useState(() => Date.now());

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');
  const [itemUserFilter, setItemUserFilter] = useState('');
  const [itemKindFilter, setItemKindFilter] = useState<'all' | 'file' | 'text'>('all');
  const [itemStatusFilter, setItemStatusFilter] = useState<'all' | 'active' | 'expired'>('all');

  // Bulk selection for items
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkDeleting, setBulkDeleting] = useState(false);

  // User modals
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newUserActive, setNewUserActive] = useState(true);
  const [userModalBusy, setUserModalBusy] = useState(false);

  const [editingUser, setEditingUser] = useState<AdminUserRow | null>(null);
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editUserActive, setEditUserActive] = useState(true);

  const [deletingUser, setDeletingUser] = useState<AdminUserRow | null>(null);

  // Item modals
  const [showUploadItem, setShowUploadItem] = useState(false);
  const [uploadOwnerId, setUploadOwnerId] = useState('');
  const [uploadKind, setUploadKind] = useState<'file' | 'text'>('file');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTextTitle, setUploadTextTitle] = useState('');
  const [uploadTextBody, setUploadTextBody] = useState('');
  const [uploadTtl, setUploadTtl] = useState('default');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [itemModalBusy, setItemModalBusy] = useState(false);

  const [editingItem, setEditingItem] = useState<AdminItemRow | null>(null);
  const [editItemName, setEditItemName] = useState('');
  const [editItemOwnerId, setEditItemOwnerId] = useState('');
  const [editItemExpiryMode, setEditItemExpiryMode] = useState('keep');
  const [editItemCustomExpiry, setEditItemCustomExpiry] = useState('');
  const [editItemText, setEditItemText] = useState('');
  const [editItemTextLoaded, setEditItemTextLoaded] = useState(false);
  const [editItemTextLoading, setEditItemTextLoading] = useState(false);

  const [deletingItem, setDeletingItem] = useState<AdminItemRow | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/overview');
      if (res.status === 401) {
        toast.error('Admin session expired. Please sign in again.');
        window.location.assign('/admin');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        stats?: AdminOverviewStats;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Failed to load overview stats.');
        return;
      }
      if (data.stats) setStats(data.stats);
    } catch {
      toast.error('Network error while loading overview.');
    }
  }, [toast]);

  const loadUsers = useCallback(
    async (q = userSearch) => {
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        const res = await fetch(`/api/admin/users?${params.toString()}`);
        if (res.status === 401) {
          toast.error('Admin session expired. Please sign in again.');
          window.location.assign('/admin');
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          users?: AdminUserRow[];
          error?: string;
        };
        if (!res.ok) {
          toast.error(data.error || 'Failed to load users.');
          return;
        }
        setUsers(data.users ?? []);
      } catch {
        toast.error('Network error while loading users.');
      }
    },
    [userSearch, toast],
  );

  const loadItems = useCallback(
    async (opts?: {
      q?: string;
      userId?: string;
      kind?: 'all' | 'file' | 'text';
      status?: 'all' | 'active' | 'expired';
    }) => {
      try {
        const q = opts?.q ?? itemSearch;
        const userId = opts?.userId ?? itemUserFilter;
        const kind = opts?.kind ?? itemKindFilter;
        const status = opts?.status ?? itemStatusFilter;

        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (userId) params.set('userId', userId);
        if (kind !== 'all') params.set('kind', kind);
        if (status !== 'all') params.set('status', status);

        const res = await fetch(`/api/admin/items?${params.toString()}`);
        if (res.status === 401) {
          toast.error('Admin session expired. Please sign in again.');
          window.location.assign('/admin');
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          items?: AdminItemRow[];
          error?: string;
        };
        if (!res.ok) {
          toast.error(data.error || 'Failed to load items.');
          return;
        }
        setItems(data.items ?? []);
        setSelectedIds(new Set());
      } catch {
        toast.error('Network error while loading items.');
      }
    },
    [itemSearch, itemUserFilter, itemKindFilter, itemStatusFilter, toast],
  );

  const applySettingsToForm = useCallback((next: RetentionSettingsDTO) => {
    setSettings(next);
    const mapped = minutesToForm(next.defaultRetentionMinutes);
    setNeverExpires(mapped.neverExpires);
    setDurationValue(mapped.value);
    setDurationUnit(mapped.unit);
    setAllowUserOverride(next.allowUserOverride);
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/settings');
      if (res.status === 401) {
        toast.error('Admin session expired. Please sign in again.');
        window.location.assign('/admin');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as {
        settings?: RetentionSettingsDTO;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Failed to load settings.');
        return;
      }
      if (data.settings) {
        applySettingsToForm(data.settings);
      }
    } catch {
      toast.error('Network error while loading settings.');
    }
  }, [toast, applySettingsToForm]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      await Promise.all([loadOverview(), loadUsers(), loadItems(), loadSettings()]);
    } finally {
      setLoading(false);
    }
  }, [loadOverview, loadUsers, loadItems, loadSettings]);

  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const [ovRes, usersRes, itemsRes, settingsRes] = await Promise.all([
          fetch('/api/admin/overview'),
          fetch('/api/admin/users'),
          fetch('/api/admin/items'),
          fetch('/api/admin/settings'),
        ]);
        if (!active) return;
        if (
          ovRes.status === 401 ||
          usersRes.status === 401 ||
          itemsRes.status === 401 ||
          settingsRes.status === 401
        ) {
          toast.error('Admin session expired. Please sign in again.');
          window.location.assign('/admin');
          return;
        }
        const [ovData, usersData, itemsData, settingsData] = await Promise.all([
          ovRes.json().catch(() => ({})) as Promise<{ stats?: AdminOverviewStats }>,
          usersRes.json().catch(() => ({})) as Promise<{ users?: AdminUserRow[] }>,
          itemsRes.json().catch(() => ({})) as Promise<{ items?: AdminItemRow[] }>,
          settingsRes.json().catch(() => ({})) as Promise<{ settings?: RetentionSettingsDTO }>,
        ]);
        if (!active) return;
        if (ovRes.ok && ovData.stats) setStats(ovData.stats);
        if (usersRes.ok) setUsers(usersData.users ?? []);
        if (itemsRes.ok) setItems(itemsData.items ?? []);
        if (settingsRes.ok && settingsData.settings) {
          applySettingsToForm(settingsData.settings);
        }
      } catch {
        if (active) toast.error('Network error while loading admin data.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, [toast, applySettingsToForm]);

  // Re-fetch on filter changes
  const firstUserFilter = useRef(true);
  useEffect(() => {
    if (firstUserFilter.current) {
      firstUserFilter.current = false;
      return;
    }
    const t = setTimeout(() => void loadUsers(userSearch), 220);
    return () => clearTimeout(t);
  }, [userSearch, loadUsers]);

  const firstItemFilter = useRef(true);
  useEffect(() => {
    if (firstItemFilter.current) {
      firstItemFilter.current = false;
      return;
    }
    const t = setTimeout(() => void loadItems(), 220);
    return () => clearTimeout(t);
  }, [itemSearch, itemUserFilter, itemKindFilter, itemStatusFilter, loadItems]);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch('/api/admin/auth/logout', { method: 'POST' });
      if (!res.ok) {
        toast.error('Could not sign out. Please try again.');
        setLoggingOut(false);
        return;
      }
      window.location.assign('/admin');
    } catch {
      toast.error('Network error while signing out.');
      setLoggingOut(false);
    }
  }

  async function handleDownload(item: AdminItemRow) {
    setDownloadingId(item.id);
    try {
      const res = await fetch(`/api/items/${item.id}/download?mode=url`);
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        filename?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        toast.error(data.error || 'Could not start download.');
        return;
      }
      const link = document.createElement('a');
      link.href = data.url;
      link.download = data.filename || item.displayName;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      toast.error('Network error while preparing download.');
    } finally {
      setDownloadingId((curr) => (curr === item.id ? null : curr));
    }
  }

  async function handlePurgeExpired() {
    setPurging(true);
    try {
      const res = await fetch('/api/admin/purge-expired', { method: 'POST' });
      const data = (await res.json().catch(() => ({}))) as {
        purgedCount?: number;
        freedBytes?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Failed to purge expired items.');
        return;
      }
      const count = data.purgedCount ?? 0;
      toast.success(
        count > 0
          ? `Purged ${count} expired item${count === 1 ? '' : 's'} (${formatBytes(data.freedBytes ?? 0)}).`
          : 'No expired items to purge.',
      );
      await refreshAll();
    } catch {
      toast.error('Network error while purging.');
    } finally {
      setPurging(false);
    }
  }

  // Create user
  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setUserModalBusy(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          password: newPassword,
          isActive: newUserActive,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Could not create user.');
        return;
      }
      setShowCreateUser(false);
      setNewUsername('');
      setNewPassword('');
      setNewUserActive(true);
      toast.success('Created user successfully.');
      await refreshAll();
    } catch {
      toast.error('Network error while creating user.');
    } finally {
      setUserModalBusy(false);
    }
  }

  // Edit user
  function openEditUser(user: AdminUserRow) {
    setEditingUser(user);
    setEditUsername(user.username);
    setEditPassword('');
    setEditUserActive(user.isActive);
  }

  async function handleEditUser(e: React.FormEvent) {
    e.preventDefault();
    if (!editingUser) return;
    setUserModalBusy(true);
    try {
      const payload: { username: string; isActive: boolean; password?: string } = {
        username: editUsername,
        isActive: editUserActive,
      };
      if (editPassword.length > 0) {
        payload.password = editPassword;
      }
      const res = await fetch(`/api/admin/users/${editingUser.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Could not update user.');
        return;
      }
      setEditingUser(null);
      toast.success('User updated.');
      await refreshAll();
    } catch {
      toast.error('Network error while updating user.');
    } finally {
      setUserModalBusy(false);
    }
  }

  // Delete user
  async function handleConfirmDeleteUser() {
    if (!deletingUser) return;
    setUserModalBusy(true);
    try {
      const res = await fetch(`/api/admin/users/${deletingUser.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        deletedItemsCount?: number;
      };
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete user.');
        return;
      }
      toast.success(
        `Deleted @${deletingUser.username} and ${data.deletedItemsCount ?? 0} stored item(s).`,
      );
      setDeletingUser(null);
      await refreshAll();
    } catch {
      toast.error('Network error while deleting user.');
    } finally {
      setUserModalBusy(false);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    const resolvedMinutes = formToMinutes(neverExpires, durationValue, durationUnit);
    if (resolvedMinutes === 'invalid') {
      toast.error(
        `Enter a valid duration between ${MIN_RETENTION_MINUTES} minutes and 365 days.`,
      );
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          defaultRetentionMinutes: resolvedMinutes,
          allowUserOverride,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        settings?: RetentionSettingsDTO;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        toast.error(data.error || 'Could not save retention settings.');
        return;
      }
      applySettingsToForm(data.settings);
      toast.success(
        `Default retention updated to ${formatRetentionLabel(data.settings.defaultRetentionMinutes)}.`,
      );
    } catch {
      toast.error('Network error while saving settings.');
    } finally {
      setSavingSettings(false);
    }
  }

  // Admin upload for any user
  function openUploadModal() {
    setUploadOwnerId(itemUserFilter || users[0]?.id || '');
    setUploadKind('file');
    setUploadFile(null);
    setUploadTextTitle('');
    setUploadTextBody('');
    setUploadTtl('default');
    setUploadProgress(0);
    setShowUploadItem(true);
  }

  async function handleAdminUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!uploadOwnerId) {
      toast.error('Select an owner user.');
      return;
    }

    setItemModalBusy(true);
    try {
      if (uploadKind === 'text') {
        const res = await fetch('/api/admin/items/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userId: uploadOwnerId,
            title: uploadTextTitle,
            content: uploadTextBody,
            ttl: uploadTtl,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          toast.error(data.error || 'Failed to save text item.');
          return;
        }
        toast.success('Text note saved.');
      } else {
        if (!uploadFile) {
          toast.error('Select a file to upload.');
          return;
        }
        await uploadFileWithFallback<AdminItemRow>({
          file: uploadFile,
          ttl: uploadTtl,
          userId: uploadOwnerId,
          presignUrl: '/api/admin/items/presign',
          confirmUrl: '/api/admin/items/confirm',
          fallbackUrl: '/api/admin/items/upload',
          onProgress: setUploadProgress,
        });
        toast.success(`Uploaded "${uploadFile.name}".`);
      }

      setShowUploadItem(false);
      await refreshAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setItemModalBusy(false);
    }
  }

  // Edit item (full privileges including editing text content directly)
  async function openEditItem(item: AdminItemRow) {
    setEditingItem(item);
    setEditItemName(item.displayName);
    setEditItemOwnerId(item.userId);
    setEditItemExpiryMode('keep');
    setEditItemCustomExpiry(
      item.expiresAt ? new Date(item.expiresAt).toISOString().slice(0, 16) : '',
    );
    setEditItemText('');
    setEditItemTextLoaded(false);

    if (item.kind === 'text') {
      setEditItemTextLoading(true);
      try {
        const res = await fetch(`/api/items/${item.id}/content`);
        const data = (await res.json().catch(() => ({}))) as {
          content?: string;
          error?: string;
        };
        if (res.ok && typeof data.content === 'string') {
          setEditItemText(data.content);
          setEditItemTextLoaded(true);
        } else if (!res.ok) {
          toast.error(data.error || 'Could not load text content.');
        }
      } catch {
        toast.error('Network error while loading text content.');
      } finally {
        setEditItemTextLoading(false);
      }
    }
  }

  async function handleSaveItemEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setItemModalBusy(true);
    try {
      const payload: {
        displayName: string;
        userId: string;
        expiresAt?: string | null;
        textContent?: string;
      } = {
        displayName: editItemName,
        userId: editItemOwnerId,
      };

      if (editItemExpiryMode === 'never') {
        payload.expiresAt = null;
      } else if (editItemExpiryMode === 'custom') {
        if (!editItemCustomExpiry) {
          toast.error('Choose a custom expiry date/time.');
          setItemModalBusy(false);
          return;
        }
        payload.expiresAt = new Date(editItemCustomExpiry).toISOString();
      } else if (editItemExpiryMode !== 'keep') {
        payload.expiresAt = editItemExpiryMode;
      }

      if (editingItem.kind === 'text' && editItemTextLoaded) {
        payload.textContent = editItemText;
      }

      const res = await fetch(`/api/admin/items/${editingItem.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Could not update item.');
        return;
      }
      setEditingItem(null);
      toast.success('Item updated.');
      await refreshAll();
    } catch {
      toast.error('Network error while updating item.');
    } finally {
      setItemModalBusy(false);
    }
  }

  // Delete single item
  async function handleConfirmDeleteItem() {
    if (!deletingItem) return;
    setItemModalBusy(true);
    try {
      const res = await fetch(`/api/admin/items/${deletingItem.id}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete item.');
        return;
      }
      toast.success(`Deleted "${deletingItem.displayName}".`);
      setDeletingItem(null);
      await refreshAll();
    } catch {
      toast.error('Network error while deleting item.');
    } finally {
      setItemModalBusy(false);
    }
  }

  // Bulk delete
  async function handleBulkDelete() {
    if (selectedIds.size === 0) return;
    setBulkDeleting(true);
    try {
      const res = await fetch('/api/admin/items/bulk-delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        deletedCount?: number;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Bulk delete failed.');
        return;
      }
      toast.success(`Deleted ${data.deletedCount ?? 0} item(s).`);
      await refreshAll();
    } catch {
      toast.error('Network error during bulk delete.');
    } finally {
      setBulkDeleting(false);
    }
  }

  function toggleSelectAll() {
    if (selectedIds.size === items.length && items.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(items.map((i) => i.id)));
    }
  }

  function toggleSelectOne(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div className="min-h-screen pb-16">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b-2 border-[#1E1D1B] bg-[#141413] text-[#FDFBF7]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" className="hidden sm:block">
              <div className="inline-flex items-center gap-2">
                <span className="inline-flex h-8 w-8 items-center justify-center border border-[#FDFBF7] bg-[#E8491D] text-[#FDFBF7]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <div>
                  <div className="font-display text-sm font-bold tracking-wide leading-none">
                    SAMOYIK ADMIN
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-[#B8B4AC]">
                    {adminEmail}
                  </div>
                </div>
              </div>
            </Link>
            <div className="flex items-center gap-2 sm:hidden">
              <ShieldCheck className="h-5 w-5 text-[#E8491D]" />
              <span className="font-display text-sm font-bold">ADMIN</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={purging}
              onClick={() => void handlePurgeExpired()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#E8491D] bg-[#E8491D] px-3 py-1.5 font-mono text-[11px] font-bold text-[#FDFBF7] transition-colors hover:bg-[#CF3D14] disabled:opacity-60"
            >
              {purging ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              Purge Expired
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 border border-[#5C5953] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#FDFBF7] hover:border-[#FDFBF7]"
            >
              Portal
            </Link>

            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-[#5C5953] bg-transparent px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[#FDFBF7] hover:border-[#FDFBF7] disabled:opacity-60"
            >
              {loggingOut ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <LogOut className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">{loggingOut ? 'Signing Out…' : 'Sign Out'}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 sm:pt-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <BrandMark compact href="/" />
            <p className="mt-1.5 text-xs text-[#5C5953]">
              Full edit, reassignment, and permanent deletion across all users and uploads.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshAll()}
            className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold text-[#141413] hover:bg-[#EFECE4]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {/* KPI Cards */}
        <section className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
          <div className="vault-card-sm p-4">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#5C5953] uppercase">
              Total Users
            </p>
            <p className="font-display mt-1 text-2xl font-bold text-[#141413] sm:text-3xl">
              {stats?.totalUsers ?? '—'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#1E7A56]">
              {stats?.activeUsers ?? 0} active
            </p>
          </div>

          <div className="vault-card-sm p-4">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#5C5953] uppercase">
              Stored Items
            </p>
            <p className="font-display mt-1 text-2xl font-bold text-[#141413] sm:text-3xl">
              {stats?.totalItems ?? '—'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#5C5953]">
              {stats?.fileCount ?? 0} files · {stats?.textCount ?? 0} notes
            </p>
          </div>

          <div className="vault-card-sm p-4">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#5C5953] uppercase">
              Storage Used
            </p>
            <p className="font-display mt-1 text-2xl font-bold text-[#141413] sm:text-3xl">
              {stats ? formatBytes(stats.totalBytes) : '—'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#5C5953]">Live stored objects</p>
          </div>

          <div className="vault-card-sm p-4">
            <p className="font-mono text-[10px] font-bold tracking-wider text-[#5C5953] uppercase">
              Expired Pending
            </p>
            <p className="font-display mt-1 text-2xl font-bold text-[#E8491D] sm:text-3xl">
              {stats?.expiredCount ?? '—'}
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#5C5953]">Ready to purge</p>
          </div>
        </section>

        {/* Primary Tabs */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1E1D1B]">
          <div className="flex flex-wrap">
            <button
              type="button"
              onClick={() => setTab('users')}
              className={`inline-flex cursor-pointer items-center gap-2 border-x-2 border-t-2 border-[#1E1D1B] px-4 py-2.5 font-display text-sm font-bold transition-colors sm:px-5 ${
                tab === 'users'
                  ? '-mb-[2px] bg-[#FDFBF7] text-[#141413]'
                  : 'bg-[#EFECE4] text-[#5C5953] hover:text-[#141413]'
              }`}
            >
              <Users className="h-4 w-4" />
              Users ({users.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('items')}
              className={`inline-flex cursor-pointer items-center gap-2 border-t-2 border-r-2 border-[#1E1D1B] px-4 py-2.5 font-display text-sm font-bold transition-colors sm:px-5 ${
                tab === 'items'
                  ? '-mb-[2px] bg-[#FDFBF7] text-[#141413]'
                  : 'bg-[#EFECE4] text-[#5C5953] hover:text-[#141413]'
              }`}
            >
              <Files className="h-4 w-4" />
              Files &amp; Text ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('settings')}
              className={`inline-flex cursor-pointer items-center gap-2 border-t-2 border-r-2 border-[#1E1D1B] px-4 py-2.5 font-display text-sm font-bold transition-colors sm:px-5 ${
                tab === 'settings'
                  ? '-mb-[2px] bg-[#FDFBF7] text-[#141413]'
                  : 'bg-[#EFECE4] text-[#5C5953] hover:text-[#141413]'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              Settings
            </button>
          </div>

          <div className="mb-2">
            {tab === 'users' ? (
              <button
                type="button"
                onClick={() => setShowCreateUser(true)}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-3 py-1.5 font-mono text-xs font-bold text-[#FDFBF7] hover:bg-[#CF3D14]"
              >
                <Plus className="h-3.5 w-3.5" />
                New User
              </button>
            ) : tab === 'items' ? (
              <button
                type="button"
                disabled={users.length === 0}
                onClick={openUploadModal}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-3 py-1.5 font-mono text-xs font-bold text-[#FDFBF7] hover:bg-[#CF3D14]"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload for User
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 border border-[#1E1D1B] bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413]">
                <Clock className="h-3.5 w-3.5 text-[#E8491D]" />
                Default: {formatRetentionLabel(settings.defaultRetentionMinutes)}
              </span>
            )}
          </div>
        </div>

        {/* Users Tab */}
        {tab === 'users' && (
          <section className="vault-card mt-4 p-4 sm:p-5">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="relative w-full sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5953]" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search usernames…"
                  className="vault-input w-full py-1.5 pr-3 pl-8 text-xs placeholder:text-[#9A958B]"
                />
              </div>
            </div>

            {users.length === 0 ? (
              <div className="border border-dashed border-[#D6D0C4] bg-[#F5F2EB] py-12 text-center font-mono text-xs text-[#5C5953]">
                No users found.
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b-2 border-[#1E1D1B] bg-[#EFECE4] font-mono text-[11px] uppercase">
                        <th className="px-3 py-2.5">Username</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5">Items</th>
                        <th className="px-3 py-2.5">Storage</th>
                        <th className="px-3 py-2.5">Created</th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D6D0C4]">
                      {users.map((u) => (
                        <tr key={u.id} className="hover:bg-[#F5F2EB]/60">
                          <td className="px-3 py-3 font-mono font-bold text-[#141413]">
                            @{u.username}
                          </td>
                          <td className="px-3 py-3">
                            <span
                              className={`inline-block border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                u.isActive
                                  ? 'border-[#1E7A56] bg-[#E6F4ED] text-[#1E7A56]'
                                  : 'border-[#E8491D] bg-[#FDEBE6] text-[#9A2D0E]'
                              }`}
                            >
                              {u.isActive ? 'Active' : 'Suspended'}
                            </span>
                          </td>
                          <td className="px-3 py-3 font-mono">{u.itemCount}</td>
                          <td className="px-3 py-3 font-mono">{formatBytes(u.totalBytes)}</td>
                          <td className="px-3 py-3 font-mono text-[#5C5953]">
                            {formatShortDate(u.createdAt)}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setItemUserFilter(u.id);
                                  setTab('items');
                                }}
                                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#EFECE4] px-2 py-1 font-mono text-[10px] font-bold text-[#141413] hover:bg-[#FDFBF7]"
                              >
                                <FolderOpen className="h-3 w-3" />
                                Files
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditUser(u)}
                                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#FDFBF7] px-2 py-1 font-mono text-[10px] font-bold text-[#141413] hover:bg-[#EFECE4]"
                              >
                                <Edit3 className="h-3 w-3" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeletingUser(u)}
                                className="inline-flex cursor-pointer items-center gap-1 border border-[#E8491D] bg-[#FDEBE6] px-2 py-1 font-mono text-[10px] font-bold text-[#9A2D0E] hover:bg-[#E8491D] hover:text-[#FDFBF7]"
                              >
                                <Trash2 className="h-3 w-3" />
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile cards */}
                <div className="space-y-3 md:hidden">
                  {users.map((u) => (
                    <div key={u.id} className="border-1.5 border-[#1E1D1B] bg-[#F5F2EB] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-sm font-bold text-[#141413]">
                            @{u.username}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-[#5C5953]">
                            {u.itemCount} items · {formatBytes(u.totalBytes)}
                          </div>
                        </div>
                        <span
                          className={`border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                            u.isActive
                              ? 'border-[#1E7A56] bg-[#E6F4ED] text-[#1E7A56]'
                              : 'border-[#E8491D] bg-[#FDEBE6] text-[#9A2D0E]'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Suspended'}
                        </span>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#D6D0C4] pt-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setItemUserFilter(u.id);
                            setTab('items');
                          }}
                          className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-bold"
                        >
                          Files
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#FDFBF7] px-2.5 py-1 font-mono text-[11px] font-bold"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingUser(u)}
                          className="inline-flex cursor-pointer items-center gap-1 border border-[#E8491D] bg-[#FDEBE6] px-2.5 py-1 font-mono text-[11px] font-bold text-[#9A2D0E]"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* Files & Text Tab */}
        {tab === 'items' && (
          <section className="vault-card mt-4 p-4 sm:p-5">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5953]" />
                <input
                  type="search"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Search filename, text, or owner…"
                  className="vault-input w-full py-1.5 pr-3 pl-8 text-xs placeholder:text-[#9A958B]"
                />
              </div>

              <select
                aria-label="Filter by user"
                value={itemUserFilter}
                onChange={(e) => setItemUserFilter(e.target.value)}
                className="vault-input px-2.5 py-1.5 font-mono text-[11px] font-semibold"
              >
                <option value="">All users</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    @{u.username}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by kind"
                value={itemKindFilter}
                onChange={(e) => setItemKindFilter(e.target.value as 'all' | 'file' | 'text')}
                className="vault-input px-2.5 py-1.5 font-mono text-[11px] font-semibold"
              >
                <option value="all">All types</option>
                <option value="file">Files only</option>
                <option value="text">Text only</option>
              </select>

              <select
                aria-label="Filter by status"
                value={itemStatusFilter}
                onChange={(e) => setItemStatusFilter(e.target.value as 'all' | 'active' | 'expired')}
                className="vault-input px-2.5 py-1.5 font-mono text-[11px] font-semibold"
              >
                <option value="all">All status</option>
                <option value="active">Active</option>
                <option value="expired">Expired</option>
              </select>

              {selectedIds.size > 0 && (
                <button
                  type="button"
                  disabled={bulkDeleting}
                  onClick={() => void handleBulkDelete()}
                  className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-3 py-1.5 font-mono text-[11px] font-bold text-[#FDFBF7]"
                >
                  {bulkDeleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                  Delete {selectedIds.size} Selected
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <div className="border border-dashed border-[#D6D0C4] bg-[#F5F2EB] py-12 text-center font-mono text-xs text-[#5C5953]">
                No stored items match these filters.
              </div>
            ) : (
              <>
                {/* Desktop table */}
                <div className="hidden overflow-x-auto lg:block">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b-2 border-[#1E1D1B] bg-[#EFECE4] font-mono text-[11px] uppercase">
                        <th className="w-9 px-3 py-2.5">
                          <input
                            type="checkbox"
                            aria-label="Select all items"
                            checked={items.length > 0 && selectedIds.size === items.length}
                            onChange={toggleSelectAll}
                            className="accent-[#E8491D]"
                          />
                        </th>
                        <th className="px-3 py-2.5">Item</th>
                        <th className="px-3 py-2.5">Owner</th>
                        <th className="px-3 py-2.5">Size</th>
                        <th className="px-3 py-2.5">Expiry</th>
                        <th className="px-3 py-2.5">Uploaded</th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#D6D0C4]">
                      {items.map((item) => {
                        const expiry = formatTimeRemaining(item.expiresAt);
                        return (
                          <tr key={item.id} className="hover:bg-[#F5F2EB]/60">
                            <td className="px-3 py-3">
                              <input
                                type="checkbox"
                                aria-label={`Select ${item.displayName}`}
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelectOne(item.id)}
                                className="accent-[#E8491D]"
                              />
                            </td>
                            <td className="max-w-[280px] px-3 py-3">
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex h-6 w-10 shrink-0 items-center justify-center border border-[#1E1D1B] font-mono text-[9px] font-bold ${
                                    item.kind === 'text'
                                      ? 'bg-[#141413] text-[#FDFBF7]'
                                      : 'bg-[#EFECE4] text-[#141413]'
                                  }`}
                                >
                                  {getFileStamp(item.displayName, item.kind)}
                                </span>
                                <span className="truncate font-semibold text-[#141413]">
                                  {item.displayName}
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-3 font-mono font-semibold text-[#5C5953]">
                              @{item.ownerUsername}
                            </td>
                            <td className="px-3 py-3 font-mono">{formatBytes(item.sizeBytes)}</td>
                            <td className="px-3 py-3">
                              <span
                                className={`inline-block border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                  expiry.tone === 'ok'
                                    ? 'border-[#1E7A56] bg-[#E6F4ED] text-[#1E7A56]'
                                    : expiry.tone === 'warn'
                                      ? 'border-[#B86B0A] bg-[#FDF2E0] text-[#B86B0A]'
                                      : expiry.tone === 'expired'
                                        ? 'border-[#E8491D] bg-[#FDEBE6] text-[#9A2D0E]'
                                        : 'border-[#D6D0C4] bg-[#EFECE4] text-[#5C5953]'
                                }`}
                              >
                                {expiry.label}
                              </span>
                            </td>
                            <td className="px-3 py-3 font-mono text-[#5C5953]">
                              {formatShortDate(item.createdAt)}
                            </td>
                            <td className="px-3 py-3">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={downloadingId === item.id}
                                  onClick={() => void handleDownload(item)}
                                  className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#FDFBF7] px-2 py-1 font-mono text-[10px] font-bold text-[#141413]"
                                >
                                  {downloadingId === item.id ? (
                                    <Loader2 className="h-3 w-3 animate-spin" />
                                  ) : (
                                    <Download className="h-3 w-3" />
                                  )}
                                  Get
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void openEditItem(item)}
                                  className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#EFECE4] px-2 py-1 font-mono text-[10px] font-bold text-[#141413]"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeletingItem(item)}
                                  className="inline-flex cursor-pointer items-center gap-1 border border-[#E8491D] bg-[#FDEBE6] px-2 py-1 font-mono text-[10px] font-bold text-[#9A2D0E] hover:bg-[#E8491D] hover:text-[#FDFBF7]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                  Del
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Tablet / Mobile cards */}
                <div className="space-y-3 lg:hidden">
                  {items.map((item) => {
                    const expiry = formatTimeRemaining(item.expiresAt);
                    return (
                      <div
                        key={item.id}
                        className="border-1.5 border-[#1E1D1B] bg-[#F5F2EB] p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <input
                              type="checkbox"
                              checked={selectedIds.has(item.id)}
                              onChange={() => toggleSelectOne(item.id)}
                              className="mt-1 accent-[#E8491D]"
                            />
                            <div className="min-w-0">
                              <div className="truncate font-display text-sm font-bold text-[#141413]">
                                {item.displayName}
                              </div>
                              <div className="mt-0.5 font-mono text-[11px] text-[#5C5953]">
                                @{item.ownerUsername} · {formatBytes(item.sizeBytes)}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`shrink-0 border px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                              expiry.tone === 'ok'
                                ? 'border-[#1E7A56] bg-[#E6F4ED] text-[#1E7A56]'
                                : expiry.tone === 'warn'
                                  ? 'border-[#B86B0A] bg-[#FDF2E0] text-[#B86B0A]'
                                  : expiry.tone === 'expired'
                                    ? 'border-[#E8491D] bg-[#FDEBE6] text-[#9A2D0E]'
                                    : 'border-[#D6D0C4] bg-[#EFECE4] text-[#5C5953]'
                            }`}
                          >
                            {expiry.label}
                          </span>
                        </div>

                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#D6D0C4] pt-2.5">
                          <button
                            type="button"
                            disabled={downloadingId === item.id}
                            onClick={() => void handleDownload(item)}
                            className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#FDFBF7] px-2.5 py-1 font-mono text-[11px] font-bold"
                          >
                            {downloadingId === item.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Download className="h-3 w-3" />
                            )}
                            Download
                          </button>
                          <button
                            type="button"
                            onClick={() => void openEditItem(item)}
                            className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-bold"
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            className="inline-flex cursor-pointer items-center gap-1 border border-[#E8491D] bg-[#FDEBE6] px-2.5 py-1 font-mono text-[11px] font-bold text-[#9A2D0E]"
                          >
                            <Trash2 className="h-3 w-3" />
                            Delete
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </section>
        )}
        {/* Settings Tab */}
        {tab === 'settings' && (() => {
          const previewMinutes = formToMinutes(neverExpires, durationValue, durationUnit);
          const isValidPreview = previewMinutes !== 'invalid';
          const effectiveLabel = isValidPreview
            ? formatRetentionLabel(previewMinutes)
            : 'Invalid duration';
          const sampleExpiry =
            isValidPreview && previewMinutes !== null
              ? formatShortDate(new Date(previewAnchorMs + previewMinutes * 60_000))
              : null;

          return (
            <section className="vault-card mt-4 p-5 sm:p-6">
              <div className="border-b border-[#D6D0C4] pb-4">
                <h2 className="font-display text-lg font-bold text-[#141413]">
                  Default File &amp; Text Retention
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5C5953]">
                  Configure how long newly uploaded files and text notes remain available by
                  default. Existing items keep their current expiry unless edited individually.
                </p>
              </div>

              <form onSubmit={handleSaveSettings} className="mt-5 space-y-6">
                {/* Quick Presets */}
                <div>
                  <label className="mb-2 block font-mono text-[11px] font-bold tracking-wider text-[#141413] uppercase">
                    Quick Presets
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {RETENTION_PRESETS.map((preset) => {
                      const active =
                        isValidPreview && previewMinutes === preset.minutes;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            const next = minutesToForm(preset.minutes);
                            setNeverExpires(next.neverExpires);
                            setDurationValue(next.value);
                            setDurationUnit(next.unit);
                          }}
                          className={`cursor-pointer border-1.5 border-[#1E1D1B] px-3 py-1.5 font-mono text-xs font-bold transition-colors ${
                            active
                              ? 'bg-[#141413] text-[#FDFBF7] shadow-[2px_2px_0_#E8491D]'
                              : 'bg-[#EFECE4] text-[#141413] hover:bg-[#FDFBF7]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Duration */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="retention-duration-value"
                      className="mb-1.5 block font-mono text-[11px] font-bold tracking-wider text-[#141413] uppercase"
                    >
                      Custom Duration
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="retention-duration-value"
                        type="number"
                        min={1}
                        step={1}
                        disabled={neverExpires}
                        value={durationValue}
                        onChange={(e) => setDurationValue(e.target.value)}
                        className="vault-input w-28 px-3 py-2 font-mono text-sm font-bold disabled:bg-[#EFECE4] disabled:text-[#9A958B]"
                      />
                      <select
                        aria-label="Duration unit"
                        disabled={neverExpires}
                        value={durationUnit}
                        onChange={(e) => setDurationUnit(e.target.value as DurationUnit)}
                        className="vault-input flex-1 px-3 py-2 font-mono text-xs font-bold disabled:bg-[#EFECE4] disabled:text-[#9A958B]"
                      >
                        <option value="minutes">Minutes</option>
                        <option value="hours">Hours</option>
                        <option value="days">Days</option>
                      </select>
                    </div>
                    <p className="mt-1.5 font-mono text-[10px] text-[#78746C]">
                      Range: 5 minutes to 365 days, or select No expiry.
                    </p>
                  </div>

                  {/* Summary Preview Box */}
                  <div className="border-1.5 border-[#1E1D1B] bg-[#F5F2EB] p-3.5">
                    <div className="font-mono text-[10px] font-bold tracking-wider text-[#5C5953] uppercase">
                      Effective Default Preview
                    </div>
                    <div
                      className={`font-display mt-1 text-xl font-bold ${
                        isValidPreview ? 'text-[#141413]' : 'text-[#E8491D]'
                      }`}
                    >
                      {effectiveLabel}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-[#5C5953]">
                      {!isValidPreview
                        ? 'Duration must be between 5 minutes and 365 days.'
                        : previewMinutes === null
                          ? 'New uploads stay stored until manually deleted.'
                          : `An item uploaded now expires around ${sampleExpiry}.`}
                    </p>
                  </div>
                </div>

                {/* User Override Toggle */}
                <label className="flex cursor-pointer items-start gap-3 border-1.5 border-[#1E1D1B] bg-[#FDFBF7] p-4">
                  <input
                    type="checkbox"
                    checked={allowUserOverride}
                    onChange={(e) => setAllowUserOverride(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#1E7A56]"
                  />
                  <div>
                    <div className="font-display text-sm font-bold text-[#141413]">
                      Allow users to choose a different expiry when uploading
                    </div>
                    <p className="mt-0.5 text-xs text-[#5C5953]">
                      When enabled, the default above is pre-selected and users may override it.
                      When disabled, all user uploads are strictly locked to{' '}
                      <strong className="text-[#141413]">{effectiveLabel}</strong> (enforced
                      server-side).
                    </p>
                  </div>
                </label>

                {/* Save Footer */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D6D0C4] pt-4">
                  <div className="font-mono text-[11px] text-[#78746C]">
                    {settings.updatedAt && settings.updatedBy
                      ? `Last saved by ${settings.updatedBy} · ${formatShortDate(settings.updatedAt)}`
                      : 'Using built-in default (7 days · override enabled).'}
                  </div>
                  <button
                    type="submit"
                    disabled={savingSettings || !isValidPreview}
                    className="vault-btn inline-flex cursor-pointer items-center gap-2 bg-[#E8491D] px-5 py-2.5 font-display text-sm font-bold text-[#FDFBF7] hover:bg-[#CF3D14]"
                  >
                    {savingSettings ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Saving…
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        Save Configuration
                      </>
                    )}
                  </button>
                </div>
              </form>
            </section>
          );
        })()}

      </main>

      {/* Create User Modal */}
      {showCreateUser && (
        <Modal title="Create User" onClose={() => setShowCreateUser(false)}>
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                Username
              </label>
              <input
                type="text"
                required
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="vault-input w-full px-3 py-2 text-sm"
                placeholder="unique_username"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                Password (min 3 any chars)
              </label>
              <input
                type="text"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="vault-input w-full px-3 py-2 font-mono text-sm"
                placeholder="Any 3+ characters"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={newUserActive}
                onChange={(e) => setNewUserActive(e.target.checked)}
                className="accent-[#1E7A56]"
              />
              Account is active
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateUser(false)}
                className="vault-btn-sm cursor-pointer bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={userModalBusy}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-4 py-1.5 font-mono text-xs font-bold text-[#FDFBF7]"
              >
                {userModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Create
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit User Modal */}
      {editingUser && (
        <Modal title={`Edit @${editingUser.username}`} onClose={() => setEditingUser(null)}>
          <form onSubmit={handleEditUser} className="space-y-4">
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                Username
              </label>
              <input
                type="text"
                required
                value={editUsername}
                onChange={(e) => setEditUsername(e.target.value)}
                className="vault-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                New Password (optional · min 3 any chars)
              </label>
              <input
                type="text"
                value={editPassword}
                onChange={(e) => setEditPassword(e.target.value)}
                className="vault-input w-full px-3 py-2 font-mono text-sm"
                placeholder="Leave blank to keep current password"
              />
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={editUserActive}
                onChange={(e) => setEditUserActive(e.target.checked)}
                className="accent-[#1E7A56]"
              />
              Account active (unchecking suspends &amp; revokes sessions)
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="vault-btn-sm cursor-pointer bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={userModalBusy}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#141413] px-4 py-1.5 font-mono text-xs font-bold text-[#FDFBF7]"
              >
                {userModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete User Modal */}
      {deletingUser && (
        <Modal title="Delete User & Files" onClose={() => setDeletingUser(null)}>
          <p className="text-xs leading-relaxed text-[#5C5953]">
            This will permanently delete <strong className="text-[#141413]">@{deletingUser.username}</strong> and
            wipe all <strong className="text-[#E8491D]">{deletingUser.itemCount}</strong> stored
            item(s) ({formatBytes(deletingUser.totalBytes)}). This cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingUser(null)}
              className="vault-btn-sm cursor-pointer bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={userModalBusy}
              onClick={() => void handleConfirmDeleteUser()}
              className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-4 py-1.5 font-mono text-xs font-bold text-[#FDFBF7]"
            >
              {userModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete User &amp; Files
            </button>
          </div>
        </Modal>
      )}

      {/* Upload for User Modal */}
      {showUploadItem && (
        <Modal title="Upload Item for User" onClose={() => setShowUploadItem(false)}>
          <form onSubmit={handleAdminUpload} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Owner
                </label>
                <select
                  value={uploadOwnerId}
                  onChange={(e) => setUploadOwnerId(e.target.value)}
                  className="vault-input w-full px-2.5 py-2 font-mono text-xs"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      @{u.username}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Expiry
                </label>
                <select
                  value={uploadTtl}
                  onChange={(e) => setUploadTtl(e.target.value)}
                  className="vault-input w-full px-2.5 py-2 font-mono text-xs"
                >
                  <option value="default">
                    Default ({formatRetentionLabel(settings.defaultRetentionMinutes)})
                  </option>
                  {TTL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 border-1.5 border-[#1E1D1B] bg-[#EFECE4]">
              <button
                type="button"
                onClick={() => setUploadKind('file')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 py-2 font-mono text-xs font-bold ${
                  uploadKind === 'file' ? 'bg-[#141413] text-[#FDFBF7]' : 'text-[#5C5953]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" />
                File
              </button>
              <button
                type="button"
                onClick={() => setUploadKind('text')}
                className={`flex cursor-pointer items-center justify-center gap-1.5 py-2 font-mono text-xs font-bold ${
                  uploadKind === 'text' ? 'bg-[#141413] text-[#FDFBF7]' : 'text-[#5C5953]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Text
              </button>
            </div>

            {uploadKind === 'file' ? (
              <div>
                <input
                  type="file"
                  required
                  onChange={(e) => setUploadFile(e.target.files?.[0] ?? null)}
                  className="vault-input w-full px-3 py-2 text-xs"
                />
                {itemModalBusy && uploadProgress > 0 && (
                  <p className="mt-2 font-mono text-[11px] text-[#5C5953]">
                    Uploading… {uploadProgress}%
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={uploadTextTitle}
                  onChange={(e) => setUploadTextTitle(e.target.value)}
                  placeholder="Optional filename (e.g. note.txt)"
                  className="vault-input w-full px-3 py-2 font-mono text-xs"
                />
                <textarea
                  required
                  rows={5}
                  value={uploadTextBody}
                  onChange={(e) => setUploadTextBody(e.target.value)}
                  placeholder="Enter text content…"
                  className="vault-input w-full px-3 py-2 font-mono text-xs"
                />
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowUploadItem(false)}
                className="vault-btn-sm cursor-pointer bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={itemModalBusy}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-4 py-1.5 font-mono text-xs font-bold text-[#FDFBF7]"
              >
                {itemModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Upload
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Item Modal */}
      {editingItem && (
        <Modal title="Edit Item" wide onClose={() => setEditingItem(null)}>
          <form onSubmit={handleSaveItemEdit} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Display Filename
                </label>
                <input
                  type="text"
                  required
                  value={editItemName}
                  onChange={(e) => setEditItemName(e.target.value)}
                  className="vault-input w-full px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Owner
                </label>
                <select
                  value={editItemOwnerId}
                  onChange={(e) => setEditItemOwnerId(e.target.value)}
                  className="vault-input w-full px-2.5 py-2 font-mono text-xs"
                >
                  {users.map((u) => (
                    <option key={u.id} value={u.id}>
                      @{u.username}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Expiry
                </label>
                <select
                  value={editItemExpiryMode}
                  onChange={(e) => setEditItemExpiryMode(e.target.value)}
                  className="vault-input w-full px-2.5 py-2 font-mono text-xs"
                >
                  <option value="keep">
                    Keep current ({formatTimeRemaining(editingItem.expiresAt).label})
                  </option>
                  <option value="1h">Reset to 1 hour</option>
                  <option value="24h">Reset to 24 hours</option>
                  <option value="7d">Reset to 7 days</option>
                  <option value="30d">Reset to 30 days</option>
                  <option value="never">No expiry</option>
                  <option value="custom">Custom date &amp; time…</option>
                </select>
              </div>

              {editItemExpiryMode === 'custom' && (
                <div>
                  <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                    Custom Expiry (UTC)
                  </label>
                  <input
                    type="datetime-local"
                    value={editItemCustomExpiry}
                    onChange={(e) => setEditItemCustomExpiry(e.target.value)}
                    className="vault-input w-full px-2.5 py-2 font-mono text-xs"
                  />
                </div>
              )}
            </div>

            <div className="border border-[#D6D0C4] bg-[#F5F2EB] px-3 py-2 font-mono text-[10px] break-all text-[#5C5953]">
              Storage key: {editingItem.r2Key}
            </div>

            {editingItem.kind === 'text' && (
              <div>
                <label className="mb-1 block font-mono text-[11px] font-bold uppercase">
                  Text Content
                </label>
                {editItemTextLoading ? (
                  <div className="flex items-center gap-2 border border-[#D6D0C4] bg-[#F5F2EB] px-3 py-6 font-mono text-xs text-[#5C5953]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading current content…
                  </div>
                ) : (
                  <textarea
                    rows={8}
                    value={editItemText}
                    onChange={(e) => setEditItemText(e.target.value)}
                    className="vault-input w-full px-3 py-2.5 font-mono text-xs leading-relaxed"
                  />
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="vault-btn-sm cursor-pointer bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={itemModalBusy || editItemTextLoading}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#141413] px-4 py-1.5 font-mono text-xs font-bold text-[#FDFBF7]"
              >
                {itemModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Item Modal */}
      {deletingItem && (
        <Modal title="Delete Item Permanently" onClose={() => setDeletingItem(null)}>
          <p className="text-xs leading-relaxed text-[#5C5953]">
            Permanently remove <strong className="text-[#141413]">{deletingItem.displayName}</strong>{' '}
            ({formatBytes(deletingItem.sizeBytes)}) owned by @{deletingItem.ownerUsername}? This
            cannot be undone.
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingItem(null)}
              className="vault-btn-sm cursor-pointer bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={itemModalBusy}
              onClick={() => void handleConfirmDeleteItem()}
              className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#E8491D] px-4 py-1.5 font-mono text-xs font-bold text-[#FDFBF7]"
            >
              {itemModalBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Delete Permanently
            </button>
          </div>
        </Modal>
      )}

      <footer className="mx-auto mt-10 flex max-w-7xl flex-wrap items-center justify-between gap-3 border-t border-[#D6D0C4] px-4 pt-4 font-mono text-[11px] text-[#78746C] sm:px-6">
        <span>Samoyik Admin Console</span>
        <div className="flex items-center gap-4">
          <Link href="/terms" className="hover:text-[#141413] hover:underline">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-[#141413] hover:underline">
            Privacy
          </Link>
        </div>
      </footer>
    </div>
  );
}

function Modal({
  title,
  wide = false,
  onClose,
  children,
}: {
  title: string;
  wide?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/55 p-4"
      onClick={onClose}
    >
      <div
        className={`vault-card max-h-[88vh] w-full overflow-auto ${wide ? 'max-w-2xl' : 'max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b-2 border-[#1E1D1B] bg-[#EFECE4] px-5 py-3">
          <h3 className="font-display text-base font-bold text-[#141413]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer border border-[#1E1D1B] bg-[#FDFBF7] p-1 text-[#141413] hover:bg-[#FDEBE6]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
