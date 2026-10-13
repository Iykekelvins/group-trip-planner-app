// Shared button look for <button> and <Link> alike. Hover only applies on devices that can hover
// (Tailwind v4 default), press feedback is a small scale, and keyboard focus gets a visible ring.
// Labels never wrap: the heights are fixed, so a second line would spill out of the button.

const base =
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full font-bold select-none " +
  "transition-[background-color,border-color,color,transform] duration-150 ease-out " +
  "active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 " +
  "disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100 " +
  "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary";

const variants = {
  primary: "bg-primary text-on-primary hover:bg-primary-hover",
  /** Sunset orange: happy moments (e.g. "Trip funded!") and the landing page's closing call to action. Use sparingly. */
  accent: "bg-accent text-on-accent hover:bg-accent-hover",
  outline: "border-2 border-text text-text hover:bg-text hover:text-ground",
  /** Confirming something that can't be undone: "Yes, remove". */
  danger: "bg-danger text-on-danger hover:opacity-90 focus-visible:outline-danger",
  /** Low-emphasis actions: "Use a different email", "Log out". */
  quiet: "text-muted underline-offset-4 hover:text-text hover:underline",
} as const;

const sizes = {
  sm: "h-10 px-4 text-sm",
  md: "h-12 px-6 text-base",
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
