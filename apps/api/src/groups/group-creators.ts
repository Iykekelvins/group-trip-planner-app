import { env } from "../env.js";

// Who may start a group. Every payment lands in one Bachs account (the app owner's), so a group run
// by someone else would collect money that person can't reach: groups are invite-only until each
// organiser can be paid directly (Bachs Connect). null = anyone (local dev only; production
// refuses to boot without the list, see env.ts).
export type GroupCreators = readonly string[] | null;

// Injection token, so tests can swap in their own list.
export const GROUP_CREATORS = Symbol("GROUP_CREATORS");

export const groupCreatorsProvider = { provide: GROUP_CREATORS, useValue: env.GROUP_CREATORS ?? null };

// Emails are stored lowercased (emailSchema), and the list is lowercased when read.
export function mayCreateGroups(creators: GroupCreators, email: string | null): boolean {
  return creators === null || (email !== null && creators.includes(email));
}
