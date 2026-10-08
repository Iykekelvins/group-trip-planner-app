export type RateLimit = { scope: "email" | "ip"; windowSeconds: number; max: number };

// Injection token, so tests can swap in their own limits.
export const LOGIN_CODE_LIMITS = Symbol("LOGIN_CODE_LIMITS");

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export const DEFAULT_LOGIN_CODE_LIMITS: RateLimit[] = [
  // Per email: stops anyone flooding one person's inbox (and our email bill).
  { scope: "email", windowSeconds: MINUTE, max: 1 },
  { scope: "email", windowSeconds: HOUR, max: 5 },
  { scope: "email", windowSeconds: DAY, max: 10 },
  // Per IP: loose on purpose. Nigerian mobile networks share one IP across many phones.
  { scope: "ip", windowSeconds: HOUR, max: 30 },
  { scope: "ip", windowSeconds: DAY, max: 100 },
];

export function describeWindow(seconds: number): string {
  if (seconds <= MINUTE) return "a minute";
  if (seconds <= HOUR) return "an hour";
  return "a day";
}
