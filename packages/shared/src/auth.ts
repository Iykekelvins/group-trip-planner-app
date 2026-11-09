import { z } from "zod";

// Trimmed and lowercased before validation, so "Ada@Mail.com " and "ada@mail.com" are one account.
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const requestCodeSchema = z.object({ email: emailSchema });
export type RequestCode = z.infer<typeof requestCodeSchema>;

export const verifyCodeSchema = z.object({
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
  // Required only the first time (account creation); ignored for existing users.
  name: z.string().trim().min(1).max(80).optional(),
});
export type VerifyCode = z.infer<typeof verifyCodeSchema>;

export const refreshTokenSchema = z.object({ refreshToken: z.string().min(1).max(200) });
export type RefreshTokenBody = z.infer<typeof refreshTokenSchema>;

// Demo mode only (EMAIL_MODE=demo): no email is sent, so the code comes back to be shown on screen.
export type RequestCodeResponse = { status: "sent"; demoCode?: string };

export type AuthTokens = { accessToken: string; refreshToken: string };
export type AuthUser = { id: string; name: string; email: string | null };
export type VerifyCodeResponse = AuthTokens & { user: AuthUser };
// GET /me: the user, plus whether they may start groups (invite-only: see GROUP_CREATORS in the API).
export type Me = AuthUser & { canCreateGroups: boolean };
