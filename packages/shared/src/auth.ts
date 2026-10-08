import { z } from "zod";

// Trimmed and lowercased before validation, so "Ada@Mail.com " and "ada@mail.com" are one account.
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email());

export const requestCodeSchema = z.object({ email: emailSchema });
export type RequestCode = z.infer<typeof requestCodeSchema>;
