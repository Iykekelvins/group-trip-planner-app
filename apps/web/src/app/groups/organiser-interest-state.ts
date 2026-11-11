// What the "I'd like to organise trips" form shows after a submit. Lives outside actions.ts because a
// "use server" file may only export async functions.
export type OrganiserInterestState = {
  tripKind?: string; // kept on errors, so it doesn't have to be typed again
  message?: string;
  issues?: Record<string, string[]>;
  saved?: boolean;
};
