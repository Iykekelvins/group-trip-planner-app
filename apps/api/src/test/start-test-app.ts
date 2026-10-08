import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { AppModule } from "../app.module.js";
import { LOGIN_CODE_LIMITS, type RateLimit } from "../auth/login-code-limits.js";
import { LoginCodeMailer } from "../auth/login-code-mailer.js";
import { configureApp } from "../configure-app.js";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";

// Stands in for email: remembers the last code "sent" to each address so tests can log in.
export class CapturingMailer {
  readonly codes = new Map<string, string>();

  sendLoginCode(email: string, code: string): Promise<void> {
    this.codes.set(email, code);
    return Promise.resolve();
  }
}

type Options = {
  // Rate limits are off by default: tests log in often, from one IP, into a shared database.
  // Rate-limit tests pass their own.
  loginCodeLimits?: RateLimit[];
};

// Boots the real app on a random free port, so tests send real HTTP requests
// through routing, pipes, guards and the error filter, exactly like production.
// Only the mailer (and, by default, rate limits) are swapped out.
export async function startTestApp({ loginCodeLimits = [] }: Options = {}) {
  const mailer = new CapturingMailer();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LoginCodeMailer)
    .useValue(mailer)
    .overrideProvider(LOGIN_CODE_LIMITS)
    .useValue(loginCodeLimits)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.listen(0, "127.0.0.1");
  const baseUrl = await app.getUrl();
  // The app's own connection pool, for tests that set up data directly (see test/groups.ts).
  const db = app.get<Db>(DB);
  return { app, baseUrl, mailer, db };
}
