import type { TripStatus } from "@trip/shared";
import { CalendarDays, Users, Wallet } from "lucide-react";
import Link from "next/link";

export const TRIP_TABS = [
  { id: "plan", label: "Plan", Icon: CalendarDays },
  { id: "money", label: "Money", Icon: Wallet },
  { id: "people", label: "People", Icon: Users },
] as const;
export type TripTab = (typeof TRIP_TABS)[number]["id"];

// The tab in the URL, or the one where the next thing to do is: money while the plan is being set
// up and paid for, the plan once it's funded.
export function resolveTab(requested: string | string[] | undefined, status: TripStatus): TripTab {
  const found = TRIP_TABS.find((t) => t.id === requested);
  if (found) return found.id;
  return status === "confirmed" || status === "funding" ? "money" : "plan";
}

// Plain links (each tab is its own URL, so back, reload and shared links land on the same one),
// styled as a row of ticket stubs. The current one is marked for screen readers too.
export function TripTabs({ href, current }: { href: string; current: TripTab }) {
  return (
    <nav aria-label="Trip sections" className="sticky top-[calc(4rem+2px)] z-[5] -mx-4 bg-ground/90 px-4 py-2 backdrop-blur sm:-mx-6 sm:px-6">
      <ul className="flex gap-1.5 sm:gap-2">
        {TRIP_TABS.map(({ id, label, Icon }) => {
          const active = id === current;
          return (
            <li key={id}>
              <Link
                href={`${href}?tab=${id}`}
                scroll={false}
                aria-current={active ? "page" : undefined}
                className={`flex min-h-11 items-center gap-1.5 rounded-full border-2 px-3 py-1.5 text-sm font-semibold whitespace-nowrap sm:gap-2 sm:px-4 sm:text-base transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                  active ? "border-primary bg-primary text-on-primary" : "border-border text-muted hover:border-text hover:text-text"
                }`}
              >
                <Icon size={16} aria-hidden="true" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
