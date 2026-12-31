import Link from 'next/link';

export function BrandMark({
  compact = false,
  href = '/',
}: {
  compact?: boolean;
  href?: string;
}) {
  const inner = (
    <div className="inline-flex items-center gap-3 select-none">
      <div
        className={`relative flex items-center justify-center border-2 border-[#1E1D1B] bg-[#141413] text-[#FDFBF7] shadow-[2.5px_2.5px_0_#E8491D] transition-shadow group-hover:shadow-[3.5px_3.5px_0_#E8491D] ${
          compact ? 'h-9 w-9' : 'h-11 w-11'
        }`}
        aria-hidden="true"
      >
        <svg
          viewBox="0 0 28 28"
          className={compact ? 'h-5 w-5' : 'h-6 w-6'}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <rect x="4" y="6" width="20" height="16" stroke="currentColor" strokeWidth="2.2" />
          <path d="M4 11H24" stroke="currentColor" strokeWidth="2" />
          <rect x="10.5" y="14.5" width="7" height="3.2" fill="#E8491D" />
          <path d="M10 6V4H18V6" stroke="currentColor" strokeWidth="2" />
        </svg>
      </div>
      <div className="leading-none">
        <div className="flex items-baseline gap-2">
          <span
            className={`font-display font-bold tracking-tight text-[#141413] ${
              compact ? 'text-lg' : 'text-2xl'
            }`}
          >
            SAMOYIK
          </span>
          <span className="font-mono text-[11px] font-semibold tracking-wide text-[#E8491D]">
            সাময়িক
          </span>
        </div>
        {!compact && (
          <p className="mt-1 font-mono text-[10px] font-medium tracking-[0.14em] text-[#5C5953] uppercase">
            Temporary Vault
          </p>
        )}
      </div>
    </div>
  );

  if (!href) return inner;

  return (
    <Link
      href={href}
      className="group inline-flex rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#E8491D]"
      aria-label="Samoyik Home"
    >
      {inner}
    </Link>
  );
}
