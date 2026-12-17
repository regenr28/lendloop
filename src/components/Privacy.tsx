/**
 * One visual cue for privacy, used everywhere personal details are protected:
 * a lock in a quiet slate-blue, kept apart from the brand green (actions) and the
 * success green (approved, available), so "this stays private" always looks the same.
 */
export function LockIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

export function PrivacyNote({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={`priv ${className}`.trim()}>
      <LockIcon />
      <span>{children}</span>
    </p>
  );
}

export function PrivateTag({ children = "Private" }: { children?: React.ReactNode }) {
  return (
    <span className="priv-tag">
      <LockIcon />
      {children}
    </span>
  );
}
