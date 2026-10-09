// Display formatting. Money arrives from the API in kobo (integers); it's only turned into naira
// here, for showing.
const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const nairaWithKobo = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2 });

/** ₦1,840,000 — whole naira, or with kobo (₦1,840,000.50) when there are any. */
export function formatNaira(kobo: number): string {
  return kobo % 100 === 0 ? naira.format(kobo / 100) : nairaWithKobo.format(kobo / 100);
}
