// Where to go after logging in (?next=/invite/…), but only somewhere on this site. Without the
// check, a link like /login?next=https://evil.example would make our own login page forward
// people to another site right after they trust it with a code: an "open redirect".
export function safeNext(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 512) return null;
  // One leading slash: "//evil.example" and "/\evil.example" are read as other sites.
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null;
  // Control characters (tabs, newlines) can sneak those past the check above.
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;
  return value;
}
