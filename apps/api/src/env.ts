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
    // How many proxies sit in front of the API and add X-Forwarded-For (Render: confirm at deploy).
    // 0 = use the direct connection's IP. Too high lets clients fake their IP, so it's never a guess.
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).default(0),
    // The web app's address: where Bachs sends members back after paying.
    WEB_URL: z.string().trim().pipe(z.url()).default("http://localhost:3001"),
    // Bachs API. Optional outside production (tests use a fake provider); sandbox by default.
    BACHS_SECRET_KEY: z.string().trim().min(1).optional(),
    BACHS_BASE_URL: z.string().trim().pipe(z.url()).default("https://sandbox-api.bachs.io"),
    // Verifies Bachs' webhook deliveries (from the webhook endpoint's page in Bachs' dashboard).
    BACHS_WEBHOOK_SECRET: z.string().trim().min(1).optional(),
    // How login codes reach people. demo: shown in the app, nothing sent (free, but anyone can log
    // in as anyone, so only for a demo with test data). A real email sender joins this list later.
    EMAIL_MODE: z.enum(["demo"]).default("demo"),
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
      if (!env.WEB_URL.startsWith("https://")) {
        ctx.addIssue({ code: "custom", path: ["WEB_URL"], message: "Production needs an https web address" });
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

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment:", z.flattenError(parsed.error).fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
