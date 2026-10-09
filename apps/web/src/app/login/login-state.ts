// What the login form shows, returned by the login action after every submit.
// Lives outside actions.ts because a "use server" file may only export async functions.
export type LoginState = {
  email: string;
  sent: boolean; // a code was emailed: ask for it
  needsName: boolean; // the code was right but this email has no account yet
  code?: string; // kept while asking for a name, so it doesn't have to be typed again
  demoCode?: string; // demo mode only: no email is sent, so the API returns the code to show here
  message?: string;
  issues?: Record<string, string[]>;
};

export const initialLoginState: LoginState = { email: "", sent: false, needsName: false };
