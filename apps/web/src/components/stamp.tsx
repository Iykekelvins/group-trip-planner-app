import type { CSSProperties, ReactNode } from "react";
import { Reveal } from "./reveal";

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
  const classes = `inline-flex items-center gap-1 rounded-md border-current font-mono font-bold whitespace-nowrap uppercase tracking-wider outline outline-current ${sizing} ${tones[tone]} ${className}`;
  const style = { rotate: `${tilt}deg` } as CSSProperties;
  // "view": lands as it scrolls into view (<Reveal>). "load": lands on page load, CSS only.
  if (animate === "view") {
    return (
      <Reveal as="span" kind="stamp" style={style} className={classes}>
        {children}
      </Reveal>
    );
  }
  return (
    <span
      style={animate === "load" ? ({ ...style, "--stamp-delay": `${delay}ms` } as CSSProperties) : style}
      className={`${classes} ${animate === "load" ? "stamp-on-load" : ""}`}
    >
      {children}
    </span>
  );
}
