import { z } from "zod";

// v1 trips are single-currency.
export const CURRENCY = "NGN";

// All money inside the app is integer kobo (₦1 = 100 kobo). Integers add and compare exactly;
// decimals like 0.1 + 0.2 don't. Convert only at the edges: provider APIs and display.
export const koboSchema = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export type Kobo = z.infer<typeof koboSchema>;

const DECIMAL_AMOUNT = /^(\d+)(?:\.(\d+))?$/;

// Provider amount ("50000.00") -> kobo (5000000).
// Bachs sometimes pads to 18 decimals ("100000.000000000000000000"); extra zeros are fine,
// but a sub-kobo value is refused rather than rounded, so money never changes silently.
export function decimalToKobo(value: string): Kobo {
  const match = DECIMAL_AMOUNT.exec(value.trim());
  if (!match) throw new Error(`Invalid money amount: "${value}"`);

  const [, naira = "", fraction = ""] = match;
  if (/[1-9]/.test(fraction.slice(2))) throw new Error(`Amount has sub-kobo precision: "${value}"`);

  const kobo = Number(naira) * 100 + Number(fraction.slice(0, 2).padEnd(2, "0"));
  if (!Number.isSafeInteger(kobo)) throw new Error(`Amount too large: "${value}"`);
  return kobo;
}

// Kobo (5000000) -> provider amount ("50000.00").
export function koboToDecimal(kobo: Kobo): string {
  koboSchema.parse(kobo);
  const naira = Math.floor(kobo / 100);
  const remainder = kobo % 100;
  return `${naira}.${String(remainder).padStart(2, "0")}`;
}
