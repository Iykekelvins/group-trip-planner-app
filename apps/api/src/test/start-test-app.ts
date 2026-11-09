import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { AppModule } from "../app.module.js";
import { LOGIN_CODE_LIMITS, type RateLimit } from "../auth/login-code-limits.js";
import { LoginCodeMailer } from "../auth/login-code-mailer.js";
import { EmailSendError } from "../auth/resend-sender.js";
import { configureApp } from "../configure-app.js";
import { BachsProvider } from "../payments/bachs.provider.js";
import {
  type Checkout,
  type CreateCheckoutInput,
  PAYMENT_PROVIDER,
  type PaymentEvent,
  type PaymentProvider,
  PaymentProviderError,
  type WebhookHeaders,
} from "../payments/payment-provider.js";
import { env } from "../env.js";
import { GROUP_CREATORS, type GroupCreators } from "../groups/group-creators.js";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";

// Stands in for email: remembers the last code "sent" to each address so tests can log in.
export class CapturingMailer {
  readonly codes = new Map<string, string>();

  // Off by default, so most tests see the real-email response; the demo-mode test turns it on.
  constructor(readonly showsCode = false) {}

  // Addresses whose emails "fail", like Resend being down (per address: tests run concurrently).
  readonly failingFor = new Set<string>();

  sendLoginCode(email: string, code: string): Promise<void> {
    if (this.failingFor.has(email)) return Promise.reject(new EmailSendError("fake email service down"));
    this.codes.set(email, code);
    return Promise.resolve();
  }
}

// Stands in for Bachs: records every checkout request, and can be told to fail once for a given
// user. (Per user, not a global "fail next": tests run concurrently, and a shared flag would be
// consumed by whichever test's request happened to arrive first.)
export class FakePaymentProvider implements PaymentProvider {
  // Same name as the real one: webhook events are recorded under the provider they came from.
  readonly name = "bachs";
  readonly calls: CreateCheckoutInput[] = [];
  private readonly failOnceFor = new Set<string>();

  // Webhooks go through the REAL Bachs verification and parsing, with the test secret: tests sign
  // deliveries exactly as Bachs does (see test/webhooks.ts).
  private readonly bachs = new BachsProvider("sk_unused", "https://unused.invalid", env.BACHS_WEBHOOK_SECRET!);

  parseWebhook(rawBody: Buffer, headers: WebhookHeaders, now?: Date): PaymentEvent {
    return this.bachs.parseWebhook(rawBody, headers, now);
  }

  failNextCheckoutFor(userId: string): void {
    this.failOnceFor.add(userId);
  }

  createCheckout(input: CreateCheckoutInput): Promise<Checkout> {
    this.calls.push(input);
    const userId = input.metadata.user_id ?? "";
    if (this.failOnceFor.delete(userId)) {
      return Promise.reject(new PaymentProviderError("fake provider down", true));
    }
    // Same reference, same checkout: like Bachs' idempotency.
    return Promise.resolve({ checkoutId: `chk_${input.reference}`, checkoutUrl: `https://pay.example/${input.reference}` });
  }
}

type Options = {
  // Rate limits are off by default: tests log in often, from one IP, into a shared database.
  // Rate-limit tests pass their own.
  loginCodeLimits?: RateLimit[];
  // Demo mode: the code comes back in the response (EMAIL_MODE=demo).
  demoCodes?: boolean;
  // Who may start groups. Anyone by default (most tests create their own); the invite-only test
  // passes a list.
  groupCreators?: GroupCreators;
};

// Boots the real app on a random free port, so tests send real HTTP requests
// through routing, pipes, guards and the error filter, exactly like production.
// Only the mailer, the payment provider and (by default) rate limits and who may start groups are
// swapped out.
export async function startTestApp({ loginCodeLimits = [], demoCodes = false, groupCreators = null }: Options = {}) {
  const mailer = new CapturingMailer(demoCodes);
  const payments = new FakePaymentProvider();
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(LoginCodeMailer)
    .useValue(mailer)
    .overrideProvider(LOGIN_CODE_LIMITS)
    .useValue(loginCodeLimits)
    .overrideProvider(PAYMENT_PROVIDER)
    .useValue(payments)
    .overrideProvider(GROUP_CREATORS)
    .useValue(groupCreators)
    .compile();

  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false, rawBody: true });
  configureApp(app);
  await app.listen(0, "127.0.0.1");
  const baseUrl = await app.getUrl();
  // The app's own connection pool, for tests that set up data directly (see test/groups.ts).
  const db = app.get<Db>(DB);
  return { app, baseUrl, mailer, db, payments };
}
