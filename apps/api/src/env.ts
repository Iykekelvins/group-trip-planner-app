import { fileURLToPath } from "node:url";
import { z } from "zod";

// Local dev reads apps/api/.env. On Render there's no file; the dashboard sets real env vars,
// and variables already set always win over the file.
// Tests (Vitest sets VITEST) never read .env, so they can never touch the dev database: they use the
// local Docker Postgres set in vitest.config.ts, or .env.test / the shell to point elsewhere.
// Resolved from this file (src/ or dist/ -> apps/api/), not the current folder.
const isTest = Boolean(process.env.VITEST);
const envFile = isTest ? ".env.test" : ".env";
try {
  process.loadEnvFile(fileURLToPath(new URL(`../${envFile}`, import.meta.url)));
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  if (isTest && !process.env.DATABASE_URL) {
    throw new Error("Tests need apps/api/.env.test pointing at the Neon test branch", { cause: error });
  }
}

// Every env var the API reads is declared here and checked once at startup.
// A missing or malformed value stops the boot, instead of failing later mid-request.
const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().int().positive().default(8000),
    // .trim(): a pasted leading space once broke production.
    DATABASE_URL: z.string().trim().pipe(z.url()),
    // How many proxies sit in front of the API and add X-Forwarded-For. 0 = use the direct
    // connection's IP. Too high lets clients fake their IP, so it's never a guess. Visitors' IPs
    // come from the web server instead (CLIENT_IP_SECRET), so this only affects direct callers:
    // 0 on Render too, which puts them all in one rate-limit bucket that can't be faked.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    // Shared with the web server, which passes each visitor's IP in X-Client-IP. Without it every
    // visitor arrives from the web server's IP and they'd all share one set of IP rate limits.
    // Only requests carrying this secret may set the IP, or anyone could fake a new one per request.
    CLIENT_IP_SECRET: z.string().trim().min(32, "Use at least 32 random characters").optional(),
    // The web app's address: where Bachs sends members back after paying.
    WEB_URL: z.string().trim().pipe(z.url()).default("http://localhost:3001"),
    // Bachs API. Optional outside production (tests use a fake provider); sandbox by default.
    BACHS_SECRET_KEY: z.string().trim().min(1).optional(),
    BACHS_BASE_URL: z.string().trim().pipe(z.url()).default("https://sandbox-api.bachs.io"),
    // Verifies Bachs' webhook deliveries (from the webhook endpoint's page in Bachs' dashboard).
    BACHS_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
    // How login codes reach people. demo: shown in the app, nothing sent (anyone can log in as
    // anyone, so never in production). resend: emailed through Resend's API.
    EMAIL_MODE: z.enum(["demo", "resend"]).default("demo"),
    // Resend API key (resend.com > API Keys; "Sending access" is enough).
    RESEND_API_KEY: z.string().trim().min(1).optional(),
    // Who codes come from, on a domain verified in Resend: "Group Trips <login@trips.example.com>".
    EMAIL_FROM: z
      .string()
      .trim()
      .regex(/^([^<>]+<[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+>|[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+)$/, 'Use "Name <address@domain>" or just the address')
      .optional(),
    // Who may start a group: comma-separated emails. Every payment goes to one Bachs account, so
    // groups are invite-only. Unset = anyone (local dev only); production refuses to boot without it.
    GROUP_CREATORS: z
      .string()
      .transform((list) => list.split(",").map((email) => email.trim().toLowerCase()).filter(Boolean))
      .pipe(z.array(z.email("Use email addresses, separated by commas")).min(1, "Name at least one email"))
      .optional(),
    // Signs access tokens. Anyone holding it can forge a login as any user.
    JWT_SECRET: z.string().trim().min(32, "Use at least 32 random characters"),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === "production") {
      if (!env.BACHS_SECRET_KEY) {
        ctx.addIssue({ code: "custom", path: ["BACHS_SECRET_KEY"], message: "Production needs the Bachs secret key" });
      }
      if (!env.BACHS_WEBHOOK_SECRET) {
        ctx.addIssue({ code: "custom", path: ["BACHS_WEBHOOK_SECRET"], message: "Production needs the Bachs webhook secret" });
      }
      if (!env.CLIENT_IP_SECRET) {
        ctx.addIssue({ code: "custom", path: ["CLIENT_IP_SECRET"], message: "Production needs the secret shared with the web server" });
      }
      if (env.EMAIL_MODE === "demo") {
        // Demo mode hands the code to whoever asks, and production holds real money.
        ctx.addIssue({ code: "custom", path: ["EMAIL_MODE"], message: "Production needs a real email sender (resend)" });
      }
      if (!env.GROUP_CREATORS) {
        // Without the list anyone could start a group, and their members' money would land in an
        // account they can't reach.
        ctx.addIssue({ code: "custom", path: ["GROUP_CREATORS"], message: "Production needs the emails allowed to start groups" });
      }
      if (!env.WEB_URL.startsWith("https://")) {
        ctx.addIssue({ code: "custom", path: ["WEB_URL"], message: "Production needs an https web address" });
      }
    }
    if (env.EMAIL_MODE === "resend") {
      if (!env.RESEND_API_KEY) {
        ctx.addIssue({ code: "custom", path: ["RESEND_API_KEY"], message: "EMAIL_MODE=resend needs the Resend API key" });
      }
      if (!env.EMAIL_FROM) {
        ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "EMAIL_MODE=resend needs a sender address" });
      }
    }
    if (env.NODE_ENV === "production" && /change.?me|example|placeholder|test/i.test(env.JWT_SECRET)) {
      ctx.addIssue({ code: "custom", path: ["JWT_SECRET"], message: "Production needs a real random secret" });
    }
    // verify-full = encrypted AND the server's certificate is checked. pg v9 will make "require"
    // skip the certificate check, so production insists on verify-full explicitly.
    if (env.NODE_ENV === "production" && !/[?&]sslmode=verify-full\b/.test(env.DATABASE_URL)) {
      ctx.addIssue({ code: "custom", path: ["DATABASE_URL"], message: "Production needs sslmode=verify-full" });
    }
  });

// A blank line in .env (`RESEND_API_KEY=`, as copied from .env.example) means "not set", not "".
const setVars = Object.fromEntries(Object.entries(process.env).filter(([, value]) => value?.trim()));
const parsed = envSchema.safeParse(setVars);
if (!parsed.success) {
  console.error("Invalid environment:", z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
