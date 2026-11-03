import type { TripFieldValues } from "./trip-fields";

// What the group page's forms show after a submit. Lives outside actions.ts because a
// "use server" file may only export async functions.

export type InviteState = {
  // A new link's token. Shown once: the API stores only a hash, so it can't be fetched again.
  token?: string;
  expiresAt?: string;
  turnedOff?: boolean;
  message?: string;
};

export type MemberActionState = { message?: string };

export type CreateTripState = {
  // What was typed and ticked, kept on errors so it doesn't have to be done again.
  values?: TripFieldValues;
  picked?: string[];
  message?: string;
  issues?: Record<string, string[]>;
  created?: string; // the new trip's title, for a "created" announcement
};
