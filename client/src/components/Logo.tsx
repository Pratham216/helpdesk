/** Ticket-with-check mark, same as the favicon. */
export function Logo({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="7" fill="#0f766e" />
      <path
        d="M7 10.5a1.5 1.5 0 0 1 1.5-1.5h15a1.5 1.5 0 0 1 1.5 1.5v2.25a2.75 2.75 0 0 0 0 5.5v2.25a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 7 20.5v-2.25a2.75 2.75 0 0 0 0-5.5z"
        fill="#fff"
      />
      <path
        d="M11.5 15.6l2.4 2.4 4.6-4.8"
        fill="none"
        stroke="#0f766e"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
