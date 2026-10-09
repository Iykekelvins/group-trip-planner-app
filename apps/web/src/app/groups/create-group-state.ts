// What the "new group" form shows after a submit. Lives outside actions.ts because a
// "use server" file may only export async functions.
export type CreateGroupState = {
  name?: string; // kept on errors, so it doesn't have to be typed again
  message?: string;
  issues?: Record<string, string[]>;
  created?: string; // the new group's name, for a "created" confirmation
};
