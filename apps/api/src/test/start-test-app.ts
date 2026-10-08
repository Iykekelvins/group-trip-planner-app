import { Test, type TestingModuleBuilder } from "@nestjs/testing";
import { AppModule } from "../app.module.js";
import { LoginCodeMailer } from "../auth/login-code-mailer.js";

// Stands in for email: remembers the last code "sent" to each address so tests can log in.
export class CapturingMailer {
  readonly codes = new Map<string, string>();

  sendLoginCode(email: string, code: string): Promise<void> {
    this.codes.set(email, code);
    return Promise.resolve();
  }
}

// Boots the real app on a random free port, so tests send real HTTP requests
// through routing, pipes, guards and the error filter, exactly like production.
// Only the mailer is swapped out.
export async function startTestApp(override?: (builder: TestingModuleBuilder) => TestingModuleBuilder) {
  const mailer = new CapturingMailer();
  let builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LoginCodeMailer)
    .useValue(mailer);
  if (override) builder = override(builder);

  const moduleRef = await builder.compile();
  const app = moduleRef.createNestApplication({ logger: false });
  await app.listen(0, "127.0.0.1");
  const baseUrl = await app.getUrl();
  return { app, baseUrl, mailer };
}
