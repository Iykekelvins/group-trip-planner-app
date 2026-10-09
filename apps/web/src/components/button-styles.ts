// Shared button look for <button> and <Link> alike. Hover only applies on devices that can hover
// (Tailwind v4 default), press feedback is a small scale, and keyboard focus gets a visible ring.
// Labels never wrap: the heights are fixed, so a second line would spill out of the button.

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl font-bold select-none " +
  "transition-[background-color,border-color,color,transform] duration-150 ease-out " +
  "active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 " +
  "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary";

const variants = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  /** Happy moments only (e.g. "Trip funded!"), so sunset keeps its meaning. */
  sunset: "bg-sunset text-on-sunset hover:bg-sunset-hover",
  outline: "border-2 border-border bg-surface text-text hover:border-primary hover:text-primary",
  /** Low-emphasis actions: "Use a different email", "Log out". */
  quiet: "text-muted underline-offset-4 hover:text-text hover:underline",
} as const;

const sizes = {
  sm: "h-10 px-3 text-sm",
  md: "h-12 px-5 text-base",
} as const;

export function buttonStyles({
  variant = "primary",
  size = "md",
  className = "",
}: {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  className?: string;
} = {}) {
  return `${base} ${variants[variant]} ${sizes[size]} ${className}`.trim();
}
