'use client';

import { ArrowLeft, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { BrandMark } from './BrandMark';
import { useToast } from './ToastProvider';

export function AdminOtpLogin() {
  const toast = useToast();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (step === 'code') {
      inputRefs.current[0]?.focus();
    }
  }, [step]);

  async function requestOtp(targetEmail: string) {
    const cleanEmail = targetEmail.trim();
    if (!cleanEmail) {
      const msg = 'Please enter your admin email address.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setError(null);
    setInfo(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        email?: string;
        cooldownSeconds?: number;
        expiresMinutes?: number;
      };
      if (!res.ok) {
        const msg = data.error || 'Could not send verification code.';
        setError(msg);
        toast.error(msg);
        return;
      }
      setEmail(data.email || cleanEmail);
      setDigits(['', '', '', '', '', '']);
      setStep('code');
      setCooldown(data.cooldownSeconds ?? 30);
      const sentMsg = `A 6-digit code was sent to your email. It expires in ${data.expiresMinutes ?? 10} minutes.`;
      setInfo(sentMsg);
      toast.success('Verification code sent.');
    } catch {
      const msg = 'Network error while requesting code.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEmailSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    await requestOtp(email);
  }

  async function verifyCode(code: string) {
    if (submitting) return;
    if (code.length !== 6) {
      const msg = 'Enter the full 6-digit verification code.';
      setError(msg);
      toast.error(msg);
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/admin/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        const msg = data.error || 'Invalid verification code.';
        setError(msg);
        toast.error(msg);
        setSubmitting(false);
        return;
      }
      toast.success('Verified. Opening admin console…');
      window.location.assign('/admin');
    } catch {
      const msg = 'Network error while verifying code.';
      setError(msg);
      toast.error(msg);
      setSubmitting(false);
    }
  }

  function handleDigitChange(index: number, value: string) {
    const clean = value.replace(/\D/g, '');
    if (!clean) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      return;
    }

    if (clean.length > 1) {
      const next = [...digits];
      clean
        .slice(0, 6)
        .split('')
        .forEach((ch, offset) => {
          if (index + offset < 6) next[index + offset] = ch;
        });
      setDigits(next);
      const focusIdx = Math.min(5, index + clean.length);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = clean;
    setDigits(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    e.preventDefault();
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((ch, i) => {
      next[i] = ch;
    });
    setDigits(next);
    inputRefs.current[Math.min(5, pasted.length - 1)]?.focus();
  }

  const fullCode = digits.join('');

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-4 py-10">
      <div className="mb-6 flex items-center justify-between">
        <BrandMark compact href="/" />
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 border border-[#1E1D1B] bg-[#FDFBF7] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413] hover:bg-[#EFECE4]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Link>
      </div>

      <div className="vault-card overflow-hidden">
        <div className="flex items-center justify-between border-b-2 border-[#1E1D1B] bg-[#141413] px-5 py-4 text-[#FDFBF7]">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="h-5 w-5 text-[#E8491D]" />
            <div>
              <h1 className="font-display text-base font-bold leading-none">Admin Console</h1>
              <p className="mt-1 font-mono text-[10px] tracking-widest text-[#B8B4AC] uppercase">
                Email OTP Verification
              </p>
            </div>
          </div>
          <span className="border border-[#E8491D] px-2 py-0.5 font-mono text-[10px] font-bold text-[#E8491D]">
            STEP {step === 'email' ? '1/2' : '2/2'}
          </span>
        </div>

        <div className="p-6">
          {step === 'email' ? (
            <form onSubmit={handleEmailSubmit} noValidate>
              <h2 className="font-display text-xl font-bold text-[#141413]">
                Request one-time code
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5953]">
                Enter an authorized administrator email address. We will send a 6-digit login code
                to unlock the console.
              </p>

              <div className="mt-5 space-y-1.5">
                <label
                  htmlFor="admin-email"
                  className="font-mono text-[11px] font-bold tracking-wider text-[#141413] uppercase"
                >
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#5C5953]" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="admin@example.com"
                    className="vault-input w-full py-2.5 pr-3.5 pl-10 text-sm font-medium placeholder:text-[#9A958B]"
                  />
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
                className="vault-btn mt-5 flex w-full cursor-pointer items-center justify-center gap-2 bg-[#E8491D] px-4 py-3 font-display text-sm font-bold text-[#FDFBF7] hover:bg-[#CF3D14]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Sending OTP…
                  </>
                ) : (
                  <>
                    Send Verification Code
                    <Mail className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verifyCode(fullCode);
              }}
              noValidate
            >
              <h2 className="font-display text-xl font-bold text-[#141413]">
                Enter 6-digit code
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C5953]">
                Check the inbox for <strong className="text-[#141413]">{email}</strong>. You can
                paste the full 6-digit code into any box.
              </p>

              <div className="mt-5 grid grid-cols-6 gap-2 sm:gap-2.5">
                {digits.map((digit, index) => (
                  <input
                    key={index}
                    ref={(el) => {
                      inputRefs.current[index] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    aria-label={`Digit ${index + 1}`}
                    value={digit}
                    onChange={(e) => handleDigitChange(index, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(index, e)}
                    onPaste={handlePaste}
                    className="vault-input h-12 w-full text-center font-mono text-xl font-bold text-[#141413] sm:h-14 sm:text-2xl"
                  />
                ))}
              </div>

              {info && (
                <div className="mt-4 border border-[#1E7A56] bg-[#E6F4ED] px-3 py-2 text-xs font-medium text-[#144C36]">
                  {info}
                </div>
              )}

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
                className="vault-btn mt-5 flex w-full cursor-pointer items-center justify-center gap-2 bg-[#141413] px-4 py-3 font-display text-sm font-bold text-[#FDFBF7] hover:bg-[#E8491D]"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Verifying…
                  </>
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    Verify &amp; Unlock Console
                  </>
                )}
              </button>

              <div className="mt-4 flex items-center justify-between gap-2 font-mono text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setError(null);
                    setInfo(null);
                  }}
                  className="cursor-pointer font-semibold text-[#5C5953] underline hover:text-[#141413]"
                >
                  Change email
                </button>
                <button
                  type="button"
                  disabled={cooldown > 0 || submitting}
                  onClick={() => void requestOtp(email)}
                  className="cursor-pointer font-bold text-[#141413] underline decoration-[#E8491D] disabled:cursor-not-allowed disabled:text-[#9A958B] disabled:no-underline"
                >
                  {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      <div className="mt-5 flex items-center justify-center gap-4 font-mono text-[11px] text-[#78746C]">
        <Link href="/terms" className="hover:text-[#141413] hover:underline">
          Terms of Service
        </Link>
        <span>·</span>
        <Link href="/privacy" className="hover:text-[#141413] hover:underline">
          Privacy Policy
        </Link>
      </div>
    </main>
  );
}
