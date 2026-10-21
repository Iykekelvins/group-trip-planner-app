// The Group Trips mark: a ticket stub, tilted like it's just been handed to you, with the notches
// and tear line every ticket in the app has. app/icon.svg draws the same ticket on an ink tile.
export const TICKET_PATH =
  "M7 9H18a2 2 0 0 0 4 0H25a2 2 0 0 1 2 2V21a2 2 0 0 1-2 2H22a2 2 0 0 0-4 0H7a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2Z";

export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={`shrink-0 ${className}`}>
      <g transform="rotate(-12 16 16)">
        <path d={TICKET_PATH} className="fill-accent" />
        <path d="M20 12.5v7" className="stroke-ground" strokeWidth="1.6" strokeDasharray="1.6 1.6" />
        <path d="M8.5 14h7M8.5 18h4.5" className="stroke-on-accent" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex shrink-0 items-center gap-2">
      <LogoMark />
      {/* One line, always: headers are a fixed height, and a narrow screen truncates the name beside it instead. */}
      <span className="font-display text-2xl font-semibold tracking-tight whitespace-nowrap [font-variation-settings:'SOFT'_100]">
        Group <em className="font-medium">Trips</em>
      </span>
    </span>
  );
}
