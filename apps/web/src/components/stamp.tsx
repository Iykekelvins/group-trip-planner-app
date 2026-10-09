import type { CSSProperties, ReactNode } from "react";

// A rubber stamp: the app's way of showing a status (PAID, DUE 1 DEC, FUNDED). Double-ruled, mono,
// uppercase, tilted. Colours are text tokens that pass contrast on paper in both themes.
const tones = {
  success: "text-success",
  warning: "text-warning",
  accent: "text-on-accent-soft",
  ink: "text-text",
  /** Bright orange: only on the fixed ink panel (bg-ink), where it has the contrast. */
  onInk: "text-accent",
} as const;

type StampProps = {
  children: ReactNode;
  tone?: keyof typeof tones;
  /** Degrees; stamps never land straight. */
  tilt?: number;
  size?: "sm" | "lg";
  /** "load": lands when the page opens (after `delay` ms). "view": lands as it scrolls into view. */
  animate?: "load" | "view";
  delay?: number;
  className?: string;
};

export function Stamp({ children, tone = "ink", tilt = -6, size = "sm", animate, delay = 0, className = "" }: StampProps) {
  const sizing = size === "lg" ? "border-4 px-5 py-2 text-4xl outline-2 outline-offset-4" : "border-2 px-2 py-0.5 text-xs outline-1 outline-offset-2";
  // "view" is played by the landing page's ScrollReveal (data-reveal), "load" by CSS alone.
  const motion = animate === "load" ? "stamp-on-load" : "";
  return (
    <span
      data-reveal={animate === "view" ? "stamp" : undefined}
      style={{ rotate: `${tilt}deg`, "--stamp-delay": `${delay}ms` } as CSSProperties}
      className={`inline-flex items-center gap-1 rounded-md border-current font-mono font-bold whitespace-nowrap uppercase tracking-wider outline outline-current ${sizing} ${tones[tone]} ${motion} ${className}`}
    >
      {children}
    </span>
  );
}
