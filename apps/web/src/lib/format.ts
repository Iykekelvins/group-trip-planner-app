// Display formatting. Money arrives from the API in kobo (integers); it's only turned into naira
// here, for showing.
const naira = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", maximumFractionDigits: 0 });
const nairaWithKobo = new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN", minimumFractionDigits: 2 });

/** ₦1,840,000 — whole naira, or with kobo (₦1,840,000.50) when there are any. */
export function formatNaira(kobo: number): string {
  return kobo % 100 === 0 ? naira.format(kobo / 100) : nairaWithKobo.format(kobo / 100);
}

// Dates as people in Lagos read them ("9 Oct 2026"), whatever the server's time zone.
const day = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });

/** 9 Oct 2026 */
export function formatDate(iso: string): string {
  return day.format(new Date(iso));
}
