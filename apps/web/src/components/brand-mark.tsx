export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 26 26" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="24" height="24" stroke="currentColor" strokeWidth="1.5" />
      <rect x="6" y="6" width="14" height="14" stroke="currentColor" strokeWidth="1.35" />
      <path d="M9.5 13.2 12 15.6 16.8 10.4" stroke="#4f5de0" strokeWidth="1.8" strokeLinecap="square" />
    </svg>
  );
}
