export function Brand({ size = 36 }: { size?: number }) {
  return (
    <div className="brand">
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="var(--ink)" />
        <path d="M8 8v16M24 8v16M8 19l16-7" stroke="var(--bg)" strokeWidth="3.5" strokeLinecap="round" />
        <circle cx="24" cy="7" r="3.5" fill="var(--marker)" />
      </svg>
      <b>hyro</b>
    </div>
  );
}
