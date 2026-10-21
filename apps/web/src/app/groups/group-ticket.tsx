import type { GroupSummary } from "@trip/shared";
import Link from "next/link";
import { Stamp } from "@/components/stamp";

// A group's short code, printed on its tickets: GT- and the start of its id.
export const groupCode = (id: string) => `GT-${id.slice(0, 4).toUpperCase()}`;

// A group in your list, as a ticket: its name on the main part; members and your role on the
// stub below the tear. The stub has a fixed height so the notches line up with the tear line.
// The whole ticket is the link to the group; it lifts a little on hover.
export function GroupTicket({ group }: { group: GroupSummary }) {
  const code = groupCode(group.id);
  return (
    <Link
      href={`/groups/${group.id}`}
      className="group block rounded-3xl drop-shadow-[0_12px_18px_rgb(22_27_51/0.08)] transition-transform duration-200 hover:-translate-y-1 focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-primary motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="ticket-h grid grid-cols-1 grid-rows-[auto_4rem] rounded-3xl bg-surface [--tear:calc(100%-4rem)]">
        <div className="flex flex-col gap-3 p-5 sm:p-6">
          <p className="font-mono text-[0.7rem] tracking-widest text-muted uppercase">Group · {code}</p>
          <h2 className="font-display text-3xl leading-tight font-semibold tracking-tight wrap-anywhere underline-offset-4 [font-variation-settings:'SOFT'_100] group-hover:underline">
            {group.name}
          </h2>
        </div>
        <div className="flex items-center justify-between gap-3 border-t-2 border-dashed border-border px-5 sm:px-6">
          <p className="font-mono text-xs font-bold tracking-widest uppercase">
            {String(group.memberCount).padStart(2, "0")} {group.memberCount === 1 ? "member" : "members"}
          </p>
          {group.myRole === "admin" ? (
            <Stamp tone="accent" tilt={-5}>
              Organiser
            </Stamp>
          ) : (
            <span className="font-mono text-xs tracking-widest text-muted uppercase">Member</span>
          )}
        </div>
      </div>
    </Link>
  );
}
