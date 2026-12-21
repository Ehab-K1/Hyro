export function Brand({ size = 30 }: { size?: number }) {
  return (
    <div className="brand" style={{ padding: 0 }}>
      <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="var(--ink)" /><path d="M9 22V10M23 22V10M9 16h14" stroke="var(--bg)" strokeWidth="3" strokeLinecap="round" /><circle cx="23" cy="10" r="3.2" fill="var(--acc)" /></svg>
      <div><b>Hyro</b><small>Your career on autopilot</small></div>
    </div>
  );
}
