'use client';

import {
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  FileUp,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadFileWithFallback } from '@/lib/client-upload';
import type { RetentionSettingsDTO, UserDTO, VaultItemDTO } from '@/lib/types';
import {
  formatBytes,
  formatRetentionLabel,
  formatShortDate,
  formatTimeRemaining,
  getFileStamp,
} from '@/lib/validation';
import { BrandMark } from './BrandMark';
import { useToast } from './ToastProvider';

interface VaultStats {
  count: number;
  fileCount: number;
  textCount: number;
  totalBytes: number;
}

interface UploadTask {
  id: string;
  name: string;
  size: number;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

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

export function VaultWorkspace({
  initialUser,
  initialItems,
  initialStats,
  retentionSettings,
}: {
  initialUser: UserDTO;
  initialItems: VaultItemDTO[];
  initialStats: VaultStats;
  retentionSettings: RetentionSettingsDTO;
}) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const defaultRetentionLabel = formatRetentionLabel(retentionSettings.defaultRetentionMinutes);

  const [items, setItems] = useState<VaultItemDTO[]>(initialItems);
  const [stats, setStats] = useState<VaultStats>(initialStats);
  const [loadingList, setLoadingList] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'file' | 'text'>('all');

  // File uploader state
  const [fileTtl, setFileTtl] = useState('default');
  const [isDragging, setIsDragging] = useState(false);
  const [uploads, setUploads] = useState<UploadTask[]>([]);

  // Text uploader state
  const [textTitle, setTextTitle] = useState('');
  const [textContent, setTextContent] = useState('');
  const [textTtl, setTextTtl] = useState('default');
  const [savingText, setSavingText] = useState(false);

  // Confirm delete inline state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Text preview modal
  const [previewItem, setPreviewItem] = useState<VaultItemDTO | null>(null);
  const [previewContent, setPreviewContent] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Mobile composer tab
  const [mobileTab, setMobileTab] = useState<'file' | 'text'>('file');

  const fetchItems = useCallback(
    async (opts?: { q?: string; kind?: 'all' | 'file' | 'text' }) => {
      const q = opts?.q ?? search;
      const kind = opts?.kind ?? kindFilter;
      setLoadingList(true);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set('q', q.trim());
        if (kind !== 'all') params.set('kind', kind);
        const res = await fetch(`/api/items?${params.toString()}`);
        if (res.status === 401) {
          toast.error('Your session has expired. Please sign in again.');
          window.location.assign('/');
          return;
        }
        const data = (await res.json().catch(() => ({}))) as {
          items?: VaultItemDTO[];
          stats?: VaultStats;
          error?: string;
        };
        if (!res.ok) {
          toast.error(data.error || 'Could not refresh vault.');
          return;
        }
        setItems(data.items ?? []);
        if (data.stats) setStats(data.stats);
      } catch {
        toast.error('Network error while loading vault.');
      } finally {
        setLoadingList(false);
      }
    },
    [search, kindFilter, toast],
  );

  // Debounced search & kind filter reload
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetchItems({ q: search, kind: kindFilter });
    }, 220);
    return () => clearTimeout(timer);
  }, [search, kindFilter, fetchItems]);

  async function handleFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const newTasks: UploadTask[] = files.map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: file.name,
      size: file.size,
      progress: 0,
      status: 'uploading',
    }));

    setUploads((prev) => [...newTasks, ...prev].slice(0, 8));

    let successCount = 0;
    await Promise.all(
      files.map(async (file, index) => {
        const taskId = newTasks[index].id;
        try {
          await uploadFileWithFallback<VaultItemDTO>({
            file,
            ttl: fileTtl,
            presignUrl: '/api/items/presign',
            confirmUrl: '/api/items/confirm',
            fallbackUrl: '/api/items/upload',
            onProgress: (percent) => {
              setUploads((prev) =>
                prev.map((t) => (t.id === taskId ? { ...t, progress: percent } : t)),
              );
            },
          });
          successCount += 1;
          setUploads((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: 'done', progress: 100 } : t)),
          );
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Upload failed';
          setUploads((prev) =>
            prev.map((t) =>
              t.id === taskId ? { ...t, status: 'error', error: message } : t,
            ),
          );
          toast.error(`${file.name}: ${message}`);
        }
      }),
    );

    if (successCount > 0) {
      toast.success(
        `Uploaded ${successCount} file${successCount === 1 ? '' : 's'}.`,
      );
      await fetchItems();
      setTimeout(() => {
        setUploads((prev) => prev.filter((t) => t.status !== 'done'));
      }, 2800);
    }
  }

  async function handleTextSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (savingText) return;
    if (!textContent.trim() && textContent.length === 0) {
      toast.error('Enter some text to save.');
      return;
    }

    setSavingText(true);
    try {
      const res = await fetch('/api/items/text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: textTitle,
          content: textContent,
          ttl: textTtl,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        item?: VaultItemDTO;
      };
      if (!res.ok) {
        toast.error(data.error || 'Could not save text note.');
        return;
      }

      setTextTitle('');
      setTextContent('');
      toast.success(`Saved "${data.item?.displayName ?? 'note'}".`);
      await fetchItems();
    } catch {
      toast.error('Network error while saving text.');
    } finally {
      setSavingText(false);
    }
  }

  async function handleDelete(item: VaultItemDTO) {
    setDeletingId(item.id);
    try {
      const res = await fetch(`/api/items/${item.id}`, { method: 'DELETE' });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || 'Failed to delete item.');
        return;
      }
      setConfirmDeleteId(null);
      if (previewItem?.id === item.id) {
        setPreviewItem(null);
      }
      toast.success(`Permanently removed "${item.displayName}".`);
      await fetchItems();
    } catch {
      toast.error('Network error while removing item.');
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDownload(item: VaultItemDTO) {
    setDownloadingId(item.id);
    try {
      const res = await fetch(`/api/items/${item.id}/download?mode=url`);
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        filename?: string;
        error?: string;
      };
      if (res.status === 401) {
        toast.error('Your session has expired. Please sign in again.');
        window.location.assign('/');
        return;
      }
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

  async function openPreview(item: VaultItemDTO) {
    setPreviewItem(item);
    setPreviewContent('');
    setPreviewLoading(true);
    try {
      const res = await fetch(`/api/items/${item.id}/content`);
      const data = (await res.json().catch(() => ({}))) as {
        content?: string;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error || 'Could not load text content.');
        setPreviewItem(null);
        return;
      }
      setPreviewContent(data.content ?? '');
    } catch {
      toast.error('Network error while loading text content.');
      setPreviewItem(null);
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleCopyText(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast.success('Copied text to clipboard.');
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 2000);
    } catch {
      toast.error('Could not copy to clipboard.');
    }
  }

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      const res = await fetch('/api/auth/logout', { method: 'POST' });
      if (!res.ok) {
        toast.error('Could not sign out. Please try again.');
        setLoggingOut(false);
        return;
      }
      window.location.assign('/');
    } catch {
      toast.error('Network error while signing out.');
      setLoggingOut(false);
    }
  }

  const textByteSize = new TextEncoder().encode(textContent).byteLength;

  return (
    <div className="min-h-screen pb-14">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b-2 border-[#1E1D1B] bg-[#FDFBF7]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <BrandMark compact href="/vault" />

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2 border border-[#1E1D1B] bg-[#EFECE4] px-3 py-1 font-mono text-xs font-semibold text-[#141413] sm:inline-flex">
              <span>{stats.count} items</span>
              <span className="text-[#9A958B]">/</span>
              <span>{formatBytes(stats.totalBytes)}</span>
            </div>

            <div className="inline-flex items-center gap-1.5 border border-[#1E1D1B] bg-[#141413] px-2.5 py-1 font-mono text-xs font-semibold text-[#FDFBF7]">
              <span className="text-[#E8491D]">@</span>
              <span className="max-w-[140px] truncate">{initialUser.username}</span>
            </div>

            <button
              type="button"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
              className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#FDFBF7] px-3 py-1 font-mono text-xs font-bold text-[#141413] hover:bg-[#EFECE4]"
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

      <main className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
        {/* Mobile stats strip */}
        <div className="mb-5 flex items-center justify-between border border-[#1E1D1B] bg-[#EFECE4] px-3 py-2 font-mono text-xs font-semibold sm:hidden">
          <span>
            {stats.count} items ({stats.fileCount} files · {stats.textCount} notes)
          </span>
          <span>{formatBytes(stats.totalBytes)}</span>
        </div>

        {/* Mobile composer switcher */}
        <div className="mb-3 grid grid-cols-2 border-2 border-[#1E1D1B] bg-[#EFECE4] md:hidden">
          <button
            type="button"
            onClick={() => setMobileTab('file')}
            className={`flex cursor-pointer items-center justify-center gap-2 border-r border-[#1E1D1B] py-2.5 font-display text-sm font-bold ${
              mobileTab === 'file' ? 'bg-[#FDFBF7] text-[#141413]' : 'text-[#5C5953]'
            }`}
          >
            <FileUp className="h-4 w-4" />
            Upload File
          </button>
          <button
            type="button"
            onClick={() => setMobileTab('text')}
            className={`flex cursor-pointer items-center justify-center gap-2 py-2.5 font-display text-sm font-bold ${
              mobileTab === 'text' ? 'bg-[#FDFBF7] text-[#141413]' : 'text-[#5C5953]'
            }`}
          >
            <FileText className="h-4 w-4" />
            Store Text
          </button>
        </div>

        {/* Dual Upload Composer */}
        <section className="grid gap-5 md:grid-cols-2">
          {/* File Dropzone Card */}
          <div
            className={`vault-card flex flex-col p-5 ${
              mobileTab === 'text' ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center border border-[#1E1D1B] bg-[#E8491D] text-[#FDFBF7]">
                  <UploadCloud className="h-4 w-4" />
                </span>
                <h2 className="font-display text-base font-bold text-[#141413]">Upload Files</h2>
              </div>
              <div className="flex items-center gap-1.5">
                {retentionSettings.allowUserOverride ? (
                  <>
                    <Clock className="h-3.5 w-3.5 text-[#5C5953]" />
                    <select
                      aria-label="File expiry duration"
                      value={fileTtl}
                      onChange={(e) => setFileTtl(e.target.value)}
                      className="vault-input px-2 py-1 font-mono text-[11px] font-semibold"
                    >
                      <option value="default">Default ({defaultRetentionLabel})</option>
                      {TTL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 border border-[#1E1D1B] bg-[#EFECE4] px-2 py-1 font-mono text-[11px] font-semibold text-[#141413]">
                    <Lock className="h-3 w-3 text-[#5C5953]" />
                    Auto-expiry: {defaultRetentionLabel}
                  </span>
                )}
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  void handleFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex min-h-[168px] flex-1 cursor-pointer flex-col items-center justify-center border-2 border-dashed px-4 py-6 text-center transition-colors ${
                isDragging
                  ? 'border-[#E8491D] bg-[#FDEBE6]'
                  : 'border-[#1E1D1B]/60 bg-[#F5F2EB] hover:border-[#E8491D] hover:bg-[#FDFBF7]'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    void handleFiles(e.target.files);
                    e.target.value = '';
                  }
                }}
              />
              <FileUp className="mb-2.5 h-8 w-8 text-[#E8491D]" />
              <p className="font-display text-sm font-bold text-[#141413]">
                Drop files here or click to browse
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#5C5953]">
                Fast direct upload · Multiple files supported
              </p>
            </div>

            {uploads.length > 0 && (
              <div className="mt-3 space-y-2">
                {uploads.map((task) => (
                  <div
                    key={task.id}
                    className="border border-[#1E1D1B] bg-[#EFECE4] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-[#141413]">{task.name}</span>
                      <span
                        className={`shrink-0 font-mono text-[11px] font-bold ${
                          task.status === 'error'
                            ? 'text-[#E8491D]'
                            : task.status === 'done'
                              ? 'text-[#1E7A56]'
                              : 'text-[#5C5953]'
                        }`}
                      >
                        {task.status === 'error'
                          ? 'Failed'
                          : task.status === 'done'
                            ? 'Saved'
                            : `${task.progress}%`}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden bg-[#D6D0C4]">
                      <div
                        className={`h-full transition-all ${
                          task.status === 'error'
                            ? 'bg-[#E8491D]'
                            : task.status === 'done'
                              ? 'bg-[#1E7A56]'
                              : 'bg-[#141413]'
                        }`}
                        style={{ width: `${task.status === 'error' ? 100 : task.progress}%` }}
                      />
                    </div>
                    {task.error && (
                      <p className="mt-1 text-[11px] text-[#9A2D0E]">{task.error}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Text Note Card */}
          <form
            onSubmit={handleTextSubmit}
            className={`vault-card flex flex-col p-5 ${
              mobileTab === 'file' ? 'hidden md:flex' : 'flex'
            }`}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center border border-[#1E1D1B] bg-[#141413] text-[#FDFBF7]">
                  <FileText className="h-4 w-4" />
                </span>
                <h2 className="font-display text-base font-bold text-[#141413]">Store Text</h2>
              </div>
              <div className="flex items-center gap-1.5">
                {retentionSettings.allowUserOverride ? (
                  <>
                    <Clock className="h-3.5 w-3.5 text-[#5C5953]" />
                    <select
                      aria-label="Text expiry duration"
                      value={textTtl}
                      onChange={(e) => setTextTtl(e.target.value)}
                      className="vault-input px-2 py-1 font-mono text-[11px] font-semibold"
                    >
                      <option value="default">Default ({defaultRetentionLabel})</option>
                      {TTL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 border border-[#1E1D1B] bg-[#EFECE4] px-2 py-1 font-mono text-[11px] font-semibold text-[#141413]">
                    <Lock className="h-3 w-3 text-[#5C5953]" />
                    Auto-expiry: {defaultRetentionLabel}
                  </span>
                )}
              </div>
            </div>

            <input
              type="text"
              value={textTitle}
              onChange={(e) => setTextTitle(e.target.value)}
              placeholder="Optional filename (e.g. api-notes.txt)"
              className="vault-input mb-2.5 w-full px-3 py-2 font-mono text-xs placeholder:text-[#9A958B]"
            />

            <textarea
              value={textContent}
              onChange={(e) => setTextContent(e.target.value)}
              placeholder="Paste code, links, notes, or raw text…"
              rows={5}
              className="vault-input flex-1 resize-none px-3 py-2.5 font-mono text-xs leading-relaxed placeholder:text-[#9A958B]"
            />

            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="font-mono text-[11px] text-[#5C5953]">
                {textContent.length} chars · {formatBytes(textByteSize)}
              </span>
              <button
                type="submit"
                disabled={savingText || textContent.length === 0}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-2 bg-[#141413] px-4 py-2 font-display text-xs font-bold tracking-wide text-[#FDFBF7] hover:bg-[#E8491D]"
              >
                {savingText ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Saving…
                  </>
                ) : (
                  'Save Text'
                )}
              </button>
            </div>
          </form>
        </section>

        {/* Vault Ledger */}
        <section className="mt-8">
          <div className="flex flex-col gap-3 border-b-2 border-[#1E1D1B] pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#141413]">Your Vault</h2>
              <p className="font-mono text-[11px] text-[#5C5953]">
                All items are downloadable and permanently deleted when removed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56 sm:flex-initial">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#5C5953]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search files or notes…"
                  className="vault-input w-full py-1.5 pr-3 pl-8 text-xs placeholder:text-[#9A958B]"
                />
              </div>

              <div className="inline-flex border-1.5 border-[#1E1D1B] bg-[#EFECE4]">
                {(['all', 'file', 'text'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKindFilter(k)}
                    className={`cursor-pointer px-2.5 py-1.5 font-mono text-[11px] font-bold uppercase transition-colors ${
                      kindFilter === k
                        ? 'bg-[#141413] text-[#FDFBF7]'
                        : 'text-[#5C5953] hover:text-[#141413]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => void fetchItems()}
                aria-label="Refresh vault"
                className="vault-btn-sm inline-flex cursor-pointer items-center justify-center bg-[#FDFBF7] p-1.5 text-[#141413] hover:bg-[#EFECE4]"
              >
                <RefreshCw className={`h-4 w-4 ${loadingList ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="mt-5 border-2 border-dashed border-[#D6D0C4] bg-[#FDFBF7] px-6 py-14 text-center">
              <div className="mx-auto mb-3 inline-flex h-12 w-12 items-center justify-center border-2 border-[#1E1D1B] bg-[#EFECE4] font-mono text-xs font-bold text-[#5C5953]">
                EMPTY
              </div>
              <h3 className="font-display text-base font-bold text-[#141413]">
                {search || kindFilter !== 'all' ? 'No matching items' : 'Your vault is empty'}
              </h3>
              <p className="mx-auto mt-1 max-w-sm text-xs text-[#5C5953]">
                {search || kindFilter !== 'all'
                  ? 'Try clearing your search or switching the filter.'
                  : 'Upload a file or paste text above to stash it safely in your vault.'}
              </p>
            </div>
          ) : (
            <div className="mt-5 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((item) => {
                const stamp = getFileStamp(item.displayName, item.kind);
                const expiry = formatTimeRemaining(item.expiresAt);
                const isConfirming = confirmDeleteId === item.id;
                const isDeleting = deletingId === item.id;

                return (
                  <article
                    key={item.id}
                    className="vault-card-sm flex flex-col justify-between p-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={`mt-0.5 inline-flex h-8 w-11 shrink-0 items-center justify-center border border-[#1E1D1B] font-mono text-[10px] font-bold tracking-wider ${
                              item.kind === 'text'
                                ? 'bg-[#141413] text-[#FDFBF7]'
                                : 'bg-[#EFECE4] text-[#141413]'
                            }`}
                          >
                            {stamp}
                          </span>
                          <div className="min-w-0">
                            <h3
                              title={item.displayName}
                              className="truncate font-display text-sm font-bold text-[#141413]"
                            >
                              {item.displayName}
                            </h3>
                            <p className="mt-0.5 font-mono text-[11px] text-[#5C5953]">
                              {formatBytes(item.sizeBytes)} · {formatShortDate(item.createdAt)}
                            </p>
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

                      {item.kind === 'text' && item.textPreview && (
                        <button
                          type="button"
                          onClick={() => void openPreview(item)}
                          className="mt-3 block w-full cursor-pointer border border-[#D6D0C4] bg-[#F5F2EB] p-2.5 text-left font-mono text-[11px] leading-relaxed text-[#3B3934] transition-colors hover:border-[#1E1D1B]"
                        >
                          <p className="line-clamp-3 break-words whitespace-pre-wrap">
                            {item.textPreview}
                          </p>
                        </button>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#D6D0C4] pt-3">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={downloadingId === item.id}
                          onClick={() => void handleDownload(item)}
                          className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#FDFBF7] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413] hover:bg-[#EFECE4]"
                        >
                          {downloadingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Download className="h-3.5 w-3.5" />
                          )}
                          Download
                        </button>
                        {item.kind === 'text' && (
                          <button
                            type="button"
                            onClick={() => void openPreview(item)}
                            className="vault-btn-sm inline-flex cursor-pointer items-center gap-1 bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413] hover:bg-[#FDFBF7]"
                          >
                            View
                          </button>
                        )}
                      </div>

                      {isConfirming ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => void handleDelete(item)}
                            className="inline-flex cursor-pointer items-center gap-1 border-1.5 border-[#1E1D1B] bg-[#E8491D] px-2.5 py-1 font-mono text-[11px] font-bold text-[#FDFBF7] hover:bg-[#CF3D14] disabled:opacity-60"
                          >
                            {isDeleting ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              'Confirm'
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={isDeleting}
                            onClick={() => setConfirmDeleteId(null)}
                            className="cursor-pointer border-1.5 border-[#1E1D1B] bg-[#FDFBF7] px-2 py-1 font-mono text-[11px] font-bold text-[#5C5953] hover:text-[#141413]"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex cursor-pointer items-center gap-1 border border-transparent px-2 py-1 font-mono text-[11px] font-bold text-[#9A2D0E] transition-colors hover:border-[#E8491D] hover:bg-[#FDEBE6]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* Text Preview Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/55 p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="vault-card flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b-2 border-[#1E1D1B] bg-[#EFECE4] px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="truncate font-display text-base font-bold text-[#141413]">
                  {previewItem.displayName}
                </h3>
                <p className="font-mono text-[11px] text-[#5C5953]">
                  {formatBytes(previewItem.sizeBytes)} · Text Note
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                className="cursor-pointer border border-[#1E1D1B] bg-[#FDFBF7] p-1 text-[#141413] hover:bg-[#FDEBE6]"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-[#F5F2EB] p-5">
              {previewLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 font-mono text-xs text-[#5C5953]">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading content…
                </div>
              ) : (
                <pre className="font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-[#141413]">
                  {previewContent}
                </pre>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t-2 border-[#1E1D1B] bg-[#FDFBF7] px-5 py-3">
              <button
                type="button"
                disabled={previewLoading}
                onClick={() => void handleCopyText(previewItem.id, previewContent)}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#141413] px-3 py-1.5 font-mono text-xs font-bold text-[#FDFBF7] hover:bg-[#E8491D]"
              >
                {copiedId === previewItem.id ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Text
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={downloadingId === previewItem.id}
                onClick={() => void handleDownload(previewItem)}
                className="vault-btn-sm inline-flex cursor-pointer items-center gap-1.5 bg-[#FDFBF7] px-3 py-1.5 font-mono text-xs font-bold text-[#141413] hover:bg-[#EFECE4]"
              >
                {downloadingId === previewItem.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                Download File
              </button>
            </div>
          </div>
        </div>
      )}

      <footer className="mx-auto mt-10 flex max-w-6xl flex-wrap items-center justify-between gap-3 border-t border-[#D6D0C4] px-4 pt-4 font-mono text-[11px] text-[#78746C] sm:px-6">
        <span>Samoyik · Temporary Vault</span>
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
