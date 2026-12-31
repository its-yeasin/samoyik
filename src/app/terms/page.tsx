import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { BrandMark } from '@/components/BrandMark';

export const metadata: Metadata = {
  title: 'Terms of Service — Samoyik',
  description: 'Terms and conditions for using the Samoyik temporary file and text vault.',
};

const SECTIONS = [
  {
    num: '01',
    title: 'Service Overview',
    body: [
      'Samoyik ("the Service") provides a lightweight, temporary vault for uploading, storing, downloading, and deleting files and plain-text notes through a web browser.',
      'By creating an account or accessing the Service, you agree to these Terms of Service and our Privacy Policy.',
    ],
  },
  {
    num: '02',
    title: 'Temporary Storage & Expiration',
    body: [
      'Samoyik is designed strictly for temporary storage and quick transfers—not as a permanent backup or archival service.',
      'Uploaded items may automatically expire and be permanently deleted according to the selected expiry window or the platform default retention policy. You are responsible for keeping your own backups of any important data.',
    ],
  },
  {
    num: '03',
    title: 'Acceptable Use & Prohibited Content',
    body: [
      'You agree not to upload, store, or share content that is illegal, harmful, infringing, or abusive. Prohibited content includes malware, phishing pages, stolen credentials, non-consensual intimate media, child sexual abuse material, violence or harassment, and copyrighted material you do not have the right to distribute.',
      'You may not attempt to disrupt, overload, scrape, probe, or bypass authentication and security controls on the Service.',
    ],
  },
  {
    num: '04',
    title: 'Accounts & Access Credentials',
    body: [
      'Accounts require only a unique username and a password. Because no email address is collected for regular user lockers, lost passwords cannot be self-recovered; please keep your credentials safe.',
      'You are responsible for all activity occurring under your account. Administrators may suspend or remove accounts that violate these Terms.',
    ],
  },
  {
    num: '05',
    title: 'Content Removal & Moderation',
    body: [
      'When you delete an item, it is permanently removed from active storage and cannot be restored.',
      'We reserve the right to remove any file, text note, or account at any time without prior notice if we reasonably believe it violates these Terms, poses a security risk, or is required to comply with applicable law.',
    ],
  },
  {
    num: '06',
    title: 'Disclaimer & Limitation of Liability',
    body: [
      'The Service is provided "as is" and "as available" without warranties of any kind, express or implied, including merchantability, fitness for a particular purpose, or uninterrupted availability.',
      'To the maximum extent permitted by law, Samoyik and its operators are not liable for any loss of data, accidental deletion, service downtime, or indirect, incidental, or consequential damages arising from your use of the Service.',
    ],
  },
  {
    num: '07',
    title: 'Changes to These Terms',
    body: [
      'We may update these Terms from time to time to reflect changes in features, policies, or legal requirements. Continued use of the Service after updates take effect constitutes acceptance of the revised Terms.',
    ],
  },
];

export default function TermsPage() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col px-4 py-6 sm:px-8 sm:py-10">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#1E1D1B] pb-4">
        <BrandMark compact href="/" />
        <div className="flex items-center gap-2">
          <Link
            href="/privacy"
            className="border border-[#1E1D1B] bg-[#EFECE4] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141413] hover:bg-[#FDFBF7]"
          >
            Privacy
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
        <div className="inline-flex items-center border border-[#1E1D1B] bg-[#E8491D] px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-[0.12em] text-[#FDFBF7] uppercase">
          Legal · Terms of Service
        </div>
        <h1 className="font-display mt-4 text-3xl font-bold tracking-tight text-[#141413] sm:text-4xl">
          Terms of Service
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
          <Link href="/privacy" className="font-semibold text-[#5C5953] hover:text-[#141413] hover:underline">
            Privacy Policy
          </Link>
          <Link href="/" className="font-semibold text-[#5C5953] hover:text-[#141413] hover:underline">
            Open Portal
          </Link>
        </div>
      </footer>
    </main>
  );
}
