'use client';

import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from './BrandMark';
import { useToast } from './ToastProvider';

type AuthMode = 'register' | 'login';

type AvailabilityState =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'available' }
  | { status: 'unavailable'; reason: string };

const SPECS = [
  {
    num: '01',
    title: 'Instant private locker',
    body: 'Pick a unique username and any 3+ character password. Registering signs you straight in.',
  },
  {
    num: '02',
    title: 'Files & raw text notes',
    body: 'Drop documents, archives, or quick text snippets. Choose an expiry window or keep until removed.',
  },
  {
    num: '03',
    title: 'True permanent delete',
    body: 'Download your items anytime, and whenever you remove one it is permanently wiped from storage.',
  },
];

export function AuthPortal() {
  const toast = useToast();
  const [mode, setMode] = useState<AuthMode>('register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [availability, setAvailability] = useState<AvailabilityState>({ status: 'idle' });

  const abortRef = useRef<AbortController | null>(null);

  function switchMode(next: AuthMode) {
    if (submitting) return;
    setMode(next);
    setError(null);
    setAvailability({ status: 'idle' });
  }

  const trimmedUsername = username.trim();

  useEffect(() => {
    if (mode !== 'register') return;
    if (trimmedUsername.length < 2 || trimmedUsername.length > 32) return;

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setAvailability({ status: 'checking' });

      try {
        const res = await fetch(
          `/api/auth/check-username?username=${encodeURIComponent(trimmedUsername)}`,
          { signal: controller.signal },
        );
        if (!res.ok) {
          if (!controller.signal.aborted) {
            setAvailability({ status: 'idle' });
          }
          return;
        }
        const data = (await res.json()) as { available?: boolean; reason?: string };
        if (controller.signal.aborted) return;
        if (data.available) {
          setAvailability({ status: 'available' });
        } else {
          setAvailability({
            status: 'unavailable',
            reason: data.reason || 'Already taken',
          });
        }
      } catch {
        if (!controller.signal.aborted) {
          setAvailability({ status: 'idle' });
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [trimmedUsername, mode]);

  const displayedAvailability: AvailabilityState =
    mode !== 'register' || trimmedUsername.length === 0
      ? { status: 'idle' }
      : trimmedUsername.length < 2
        ? { status: 'unavailable', reason: 'At least 2 characters' }
        : trimmedUsername.length > 32
          ? { status: 'unavailable', reason: 'Max 32 characters' }
          : availability;

  const passwordValid = password.length >= 3;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError(null);

    const trimmedUser = username.trim();
    if (trimmedUser.length < 2) {
      const msg = 'Username must be at least 2 characters.';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (trimmedUser.length > 32) {
      const msg = 'Username must be 32 characters or fewer.';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (mode === 'register' && password.length < 3) {
      const msg = 'Password must be at least 3 characters.';
      setError(msg);
      toast.error(msg);
      return;
    }
    if (mode === 'login' && password.length === 0) {
      const msg = 'Please enter your password.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === 'register' ? '/api/auth/register' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: trimmedUser,
          password, // Never trim password — any characters allowed
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };

      if (!res.ok) {
        const msg = data.error || 'Authentication failed. Please try again.';
        setError(msg);
        toast.error(msg);
        setSubmitting(false);
        return;
      }

      toast.success(
        mode === 'register' ? 'Locker created. Entering vault…' : 'Signed in. Opening vault…',
      );
      window.location.assign('/vault');
    } catch {
      const msg = 'Network error. Please check your connection and try again.';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col justify-between px-4 py-6 sm:px-8 sm:py-10 lg:px-10">
      {/* Top stamp strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D6D0C4] pb-4">
        <BrandMark href="/" />
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 border border-[#1E1D1B] bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-semibold tracking-wider text-[#141413] uppercase">
            <span className="h-2 w-2 rounded-full bg-[#1E7A56]" aria-hidden="true" />
            Temporary Vault Ready
          </span>
        </div>
      </div>

      {/* Main split portal */}
      <div className="my-8 grid items-center gap-8 lg:my-12 lg:grid-cols-12 lg:gap-12">
        {/* Left: Compact explanation of what this app is */}
        <section className="lg:col-span-6">
          <div className="inline-flex items-center gap-2 border border-[#1E1D1B] bg-[#E8491D] px-3 py-1 font-mono text-[11px] font-bold tracking-[0.12em] text-[#FDFBF7] uppercase">
            Temporary File &amp; Text Stash
          </div>

          <h1 className="font-display mt-5 text-3xl font-bold tracking-tight text-[#141413] sm:text-4xl lg:text-[2.85rem] lg:leading-[1.08]">
            Drop a file or note.
            <br />
            Grab it anywhere.
            <br />
            <span className="text-[#E8491D]">Wipe it for real.</span>
          </h1>

          <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#5C5953] sm:text-base">
            Samoyik is a zero-fuss temporary locker for files and plain text. Create a locker with
            any unique username and a 3+ character password—no email required—and manage everything
            directly from your browser.
          </p>

          <div className="mt-7 space-y-3 border-t-2 border-[#1E1D1B] pt-5">
            {SPECS.map((spec) => (
              <div
                key={spec.num}
                className="flex items-start gap-3.5 border-b border-[#D6D0C4] pb-3 last:border-b-0 last:pb-0"
              >
                <span className="mt-0.5 inline-flex h-6 w-8 shrink-0 items-center justify-center border border-[#1E1D1B] bg-[#EFECE4] font-mono text-[11px] font-bold text-[#141413]">
                  {spec.num}
                </span>
                <div>
                  <h2 className="font-display text-sm font-bold text-[#141413] sm:text-[15px]">
                    {spec.title}
                  </h2>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#5C5953] sm:text-[13px]">
                    {spec.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Right: Tactile Register / Sign In card */}
        <section className="lg:col-span-6 lg:pl-4">
          <div className="vault-card mx-auto w-full max-w-md overflow-hidden">
            {/* Segmented Mode Tabs */}
            <div className="grid grid-cols-2 border-b-2 border-[#1E1D1B] bg-[#EFECE4]">
              <button
                type="button"
                aria-pressed={mode === 'register'}
                onClick={() => switchMode('register')}
                className={`cursor-pointer border-r border-[#1E1D1B] px-4 py-3.5 font-display text-sm font-bold tracking-wide transition-colors ${
                  mode === 'register'
                    ? 'bg-[#FDFBF7] text-[#141413]'
                    : 'bg-[#EFECE4] text-[#5C5953] hover:text-[#141413]'
                }`}
              >
                Register
              </button>
              <button
                type="button"
                aria-pressed={mode === 'login'}
                onClick={() => switchMode('login')}
                className={`cursor-pointer px-4 py-3.5 font-display text-sm font-bold tracking-wide transition-colors ${
                  mode === 'login'
                    ? 'bg-[#FDFBF7] text-[#141413]'
                    : 'bg-[#EFECE4] text-[#5C5953] hover:text-[#141413]'
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate className="p-5 sm:p-7">
              <div className="mb-5 flex items-start justify-between gap-2">
                <div>
                  <h2 className="font-display text-xl font-bold text-[#141413]">
                    {mode === 'register' ? 'Create your locker' : 'Open your locker'}
                  </h2>
                  <p className="mt-1 text-xs text-[#5C5953]">
                    {mode === 'register'
                      ? 'You will be logged in immediately after registering.'
                      : 'Sign in with your username and password.'}
                  </p>
                </div>
                <span className="shrink-0 border border-[#D6D0C4] bg-[#EFECE4] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#5C5953] uppercase">
                  {mode === 'register' ? 'NEW' : 'KEY'}
                </span>
              </div>

              {/* Username */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-username"
                    className="font-mono text-[11px] font-bold tracking-wider text-[#141413] uppercase"
                  >
                    Username
                  </label>
                  {mode === 'register' && displayedAvailability.status !== 'idle' && (
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                        displayedAvailability.status === 'available'
                          ? 'text-[#1E7A56]'
                          : displayedAvailability.status === 'unavailable'
                            ? 'text-[#E8491D]'
                            : 'text-[#5C5953]'
                      }`}
                    >
                      {displayedAvailability.status === 'checking' && (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          Checking…
                        </>
                      )}
                      {displayedAvailability.status === 'available' && (
                        <>
                          <CheckCircle2 className="h-3 w-3" />
                          Available
                        </>
                      )}
                      {displayedAvailability.status === 'unavailable' && (
                        <>
                          <XCircle className="h-3 w-3" />
                          {displayedAvailability.reason}
                        </>
                      )}
                    </span>
                  )}
                </div>
                <input
                  id="auth-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder="e.g. yeasin_drop"
                  className="vault-input w-full px-3.5 py-2.5 text-sm font-medium placeholder:text-[#9A958B]"
                />
              </div>

              {/* Password */}
              <div className="mt-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="auth-password"
                    className="font-mono text-[11px] font-bold tracking-wider text-[#141413] uppercase"
                  >
                    Password
                  </label>
                  {mode === 'register' && (
                    <span
                      className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${
                        password.length === 0
                          ? 'text-[#78746C]'
                          : passwordValid
                            ? 'text-[#1E7A56]'
                            : 'text-[#B86B0A]'
                      }`}
                    >
                      {password.length === 0
                        ? 'Min 3 any chars'
                        : passwordValid
                          ? `${password.length} chars · Ready`
                          : `${password.length}/3 chars`}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Any 3 or more characters"
                    className="vault-input w-full py-2.5 pr-11 pl-3.5 text-sm font-medium placeholder:text-[#9A958B]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center text-[#5C5953] hover:text-[#141413]"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mt-4 border-1.5 border-[#E8491D] bg-[#FDEBE6] px-3 py-2 text-xs font-medium text-[#9A2D0E]"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="vault-btn mt-5 flex w-full cursor-pointer items-center justify-center gap-2 bg-[#E8491D] px-4 py-3 font-display text-sm font-bold tracking-wide text-[#FDFBF7] hover:bg-[#CF3D14]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {mode === 'register' ? 'Creating Locker…' : 'Signing In…'}
                  </>
                ) : (
                  <>
                    {mode === 'register' ? 'Register & Enter Vault' : 'Enter Vault'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              <p className="mt-4 text-center font-mono text-[11px] text-[#78746C]">
                {mode === 'register'
                  ? 'Already have a locker? '
                  : 'Need a temporary locker? '}
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'register' ? 'login' : 'register')}
                  className="cursor-pointer font-bold text-[#141413] underline decoration-[#E8491D] decoration-2 underline-offset-2"
                >
                  {mode === 'register' ? 'Sign In' : 'Register'}
                </button>
              </p>
            </form>
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D6D0C4] pt-4 text-xs text-[#78746C]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px]">
          <span>Temporary storage · Permanent removal on delete</span>
          <Link
            href="/terms"
            className="font-semibold text-[#5C5953] underline-offset-2 hover:text-[#141413] hover:underline"
          >
            Terms
          </Link>
          <Link
            href="/privacy"
            className="font-semibold text-[#5C5953] underline-offset-2 hover:text-[#141413] hover:underline"
          >
            Privacy
          </Link>
        </div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 border border-[#D6D0C4] bg-[#FDFBF7] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#5C5953] transition-colors hover:border-[#1E1D1B] hover:text-[#141413]"
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Admin Console
        </Link>
      </footer>
    </main>
  );
}
