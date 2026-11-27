interface ClaudeIconProps {
  className?: string;
}

export function ClaudeIcon({ className = "w-4 h-4" }: ClaudeIconProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M16.95 4.25a.9.9 0 0 0-1.6-.55l-3.1 4.45-.85-5.3a.9.9 0 0 0-1.78.02l-.75 5.28-3.18-4.4a.9.9 0 0 0-1.56.92l2.68 4.82-5.12-1.75a.9.9 0 0 0-.58 1.7l5.02 2-4.72 2.75a.9.9 0 0 0 .9 1.56l4.6-2.72-1.65 5.15a.9.9 0 0 0 1.7.56l1.75-5.1 2.25 4.92a.9.9 0 0 0 1.64-.74l-2.18-4.96 4.88 2.1a.9.9 0 0 0 .72-1.65l-4.8-2.15 5.12-1.3a.9.9 0 0 0-.42-1.75l-5.22 1.25 3.65-4.1c.24-.26.35-.62.3-.97Z" />
    </svg>
  );
}
