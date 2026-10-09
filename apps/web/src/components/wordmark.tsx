// The app's mark: a sunset over a wave on a lagoon tile, then the name.
// Colours come from the tokens, so it follows light and dark mode.
export function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 32 32" aria-hidden="true" className="size-9 shrink-0">
        <rect width="32" height="32" rx="9" className="fill-primary" />
        <path d="M10 19a6 6 0 0 1 12 0Z" className="fill-sunset" />
        <path
          d="M7 23.5q4.5-3 9 0t9 0"
          className="stroke-on-primary"
          strokeWidth="2.2"
          strokeLinecap="round"
          fill="none"
        />
      </svg>
      <span className="font-display text-2xl font-bold tracking-tight">Group Trips</span>
    </div>
  );
}
