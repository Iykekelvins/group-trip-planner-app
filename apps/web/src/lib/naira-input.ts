import { decimalToKobo } from "@trip/shared";

// What people type as money ("250,000", "₦250000.50") -> kobo, for the API.
// Commas, spaces and the ₦ sign are dropped; anything else that isn't a plain amount is an
// error, never a guess. Blank -> null (the caller decides whether that's allowed).
export function nairaInputToKobo(text: string): { kobo: number | null } | { error: string } {
  const cleaned = text.replace(/[₦,\s]/g, "");
  if (!cleaned) return { kobo: null };
  try {
    return { kobo: decimalToKobo(cleaned) };
  } catch {
    return { error: "Enter an amount in naira, like 250,000" };
  }
}
