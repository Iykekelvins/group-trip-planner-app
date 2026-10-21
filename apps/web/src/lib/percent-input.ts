// What people type as a percentage ("40", "33.33", "40%") -> basis points (4000, 3333), for the
// API. Parsed as text, like naira, so no floating point gets near the numbers. null: not a
// percentage (more than two decimals, or not a number at all).
export function percentInputToBps(text: string): number | null {
  const match = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(text.trim().replace(/\s*%$/, ""));
  if (!match) return null;
  const [, whole = "", fraction = ""] = match;
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}
