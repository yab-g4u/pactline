export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 26 26" fill="none" aria-hidden="true">
      <rect x="1" y="1" width="24" height="24" stroke="currentColor" />
      <path d="M7 19V7h6.5a3.5 3.5 0 0 1 0 7H7" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="19" cy="7" r="2" fill="var(--accent)" />
    </svg>
  );
}
