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

// Trip dates are calendar days ("2026-12-18"), the same everywhere, so they're read and shown in
// UTC: converting them to a time zone could shift a day.
const calendarDay = new Intl.DateTimeFormat("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** 18–24 Dec 2026, or 28 Dec 2026 – 3 Jan 2027 across months and years. */
export function formatDateRange(startsOn: string, endsOn: string): string {
  return calendarDay.formatRange(new Date(`${startsOn}T00:00:00Z`), new Date(`${endsOn}T00:00:00Z`));
}

/** 1 Nov 2026, for a calendar day ("2026-11-01"). */
export function formatDay(day: string): string {
  return calendarDay.format(new Date(`${day}T00:00:00Z`));
}

/** Basis points as a percentage: 4000 -> "40%", 3333 -> "33.33%". */
export function formatPercent(bps: number): string {
  return `${bps / 100}%`;
}

const weekdayDay = new Intl.DateTimeFormat("en-NG", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** Fri 18 Dec, for a calendar day ("2026-12-18"). Built from parts: en-NG adds a comma after the weekday. */
export function formatWeekday(day: string): string {
  const parts = Object.fromEntries(weekdayDay.formatToParts(new Date(`${day}T00:00:00Z`)).map((p) => [p.type, p.value]));
  return `${parts.weekday} ${parts.day} ${parts.month}`;
}

/** Every calendar day from start to end, inclusive: "2026-12-18", "2026-12-19", ... */
export function daysBetween(startsOn: string, endsOn: string): string[] {
  const days: string[] = [];
  for (let d = new Date(`${startsOn}T00:00:00Z`); d <= new Date(`${endsOn}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
    days.push(d.toISOString().slice(0, 10));
  }
  return days;
}
