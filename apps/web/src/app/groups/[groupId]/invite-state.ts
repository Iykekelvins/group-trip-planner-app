// What the invite panel shows after "Create link". Lives outside actions.ts because a
// "use server" file may only export async functions.
export type InviteState = {
  // The new link's token. Shown once: the API stores only a hash, so it can't be fetched again.
  token?: string;
  expiresAt?: string;
  message?: string;
};
