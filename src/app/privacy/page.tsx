import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';

export const metadata: Metadata = {
  title: 'Privacy Policy — Samoyik',
  description: 'How Samoyik collects, stores, protects, and deletes your data.',
};

const SECTIONS = [
  {
    num: '01',
    title: 'Information We Collect',
    body: [
      'Regular user accounts collect only the minimum information required to operate the Service: your chosen username, a securely hashed password (never stored in plain text), and the metadata of files or text notes you upload (such as display name, file size, content type, upload time, and expiry time).',
      'We do not require an email address, phone number, or real name to register a user locker. Administrator accounts use an email address solely for one-time sign-in verification.',
    ],
  },
  {
    num: '02',
    title: 'How We Use Information',
    body: [
      'We use your information strictly to authenticate your sessions, store and deliver the files and notes you upload, enforce expiration schedules, prevent abuse, and maintain the reliability of the Service.',
      'We do not sell, rent, or trade your personal information or uploaded content to third parties.',
    ],
  },
  {
    num: '03',
    title: 'File Storage & Permanent Deletion',
    body: [
      'Uploaded files and text notes are stored in private cloud object storage accessible only through authenticated, short-lived signed links.',
      'When you remove an item or when an expired item is purged, both the stored file and its database record are permanently deleted. Deleted items cannot be recovered.',
    ],
  },
  {
    num: '04',
    title: 'Cookies & Sessions',
    body: [
      'Samoyik uses strictly necessary HTTP-only session cookies to keep you signed in securely across page loads. We do not use third-party advertising or cross-site tracking cookies within the vault.',
    ],
  },
  {
    num: '05',
    title: 'Security Practices',
    body: [
      'Passwords are protected using salted cryptographic hashing (scrypt), session tokens are stored only as cryptographic hashes, and all data transfers occur over encrypted HTTPS connections.',
      'While we take reasonable precautions to protect your data, no internet-based storage service can guarantee absolute security. Please avoid uploading highly sensitive or legally regulated records unless you have additional protection.',
    ],
  },
  {
    num: '06',
    title: 'Retention & Your Control',
    body: [
      'You can view, download, or permanently delete any file or text note in your vault at any time. Items with an expiration time are automatically purged after they expire.',
      'If you would like your account and all associated data removed, you can delete your stored items directly or contact the site administrator.',
    ],
  },
  {
    num: '07',
    title: "Children's Privacy",
    body: [
      'Samoyik is not intended for children under the age of 13, and we do not knowingly collect personal information from children.',
    ],
  },
  {
    num: '08',
    title: 'Policy Updates',
    body: [
      'We may revise this Privacy Policy occasionally to reflect operational or legal changes. Any updates will be posted on this page with an updated effective date.',
    ],
  },
];

export default function PrivacyPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1E1D1B] pb-4">
        <BrandMark compact href="/" />
        <div className="flex items-center gap-2">
          <Link
            href="/terms"
            className="border border-[#1E1D1B] bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413] hover:bg-[#FDFBF7]"
          >
            Terms
          </Link>
          <Link
            href="/"
            className="vault-btn-sm inline-flex items-center gap-1.5 bg-[#FDFBF7] px-3 py-1 font-mono text-[11px] font-bold text-[#141413] hover:bg-[#EFECE4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
        </div>
      </header>

      <article className="vault-card mt-8 p-6 sm:p-9">
        <div className="inline-flex items-center border border-[#1E1D1B] bg-[#141413] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.12em] text-[#FDFBF7] uppercase">
          Legal · Privacy Policy
        </div>
        <h1 className="font-display mt-4 text-3xl font-bold tracking-tight text-[#141413] sm:text-4xl">
          Privacy Policy
        </h1>
        <p className="mt-2 font-mono text-xs text-[#5C5953]">
          Effective date: December 31, 2026
        </p>

        <div className="mt-8 space-y-6 border-t-2 border-[#1E1D1B] pt-6">
          {SECTIONS.map((section) => (
            <section
              key={section.num}
              className="border-b border-[#D6D0C4] pb-6 last:border-b-0 last:pb-0"
            >
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-6 w-8 shrink-0 items-center justify-center border border-[#1E1D1B] bg-[#EFECE4] font-mono text-[11px] font-bold text-[#141413]">
                  {section.num}
                </span>
                <h2 className="font-display text-lg font-bold text-[#141413]">
                  {section.title}
                </h2>
              </div>
              <div className="mt-2.5 space-y-2.5 pl-0 text-sm leading-relaxed text-[#46443F] sm:pl-[42px]">
                {section.body.map((paragraph, i) => (
                  <p key={i}>{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </article>

      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#D6D0C4] pt-4 font-mono text-[11px] text-[#78746C]">
        <span>Samoyik — Temporary File &amp; Text Vault</span>
        <div className="flex items-center gap-4">
          <Link href="/terms" className="font-semibold text-[#5C5953] hover:text-[#141413] hover:underline">
            Terms of Service
          </Link>
          <Link href="/" className="font-semibold text-[#5C5953] hover:text-[#141413] hover:underline">
            Open Portal
          </Link>
        </div>
      </footer>
    </main>
  );
}
