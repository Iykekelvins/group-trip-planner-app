import { Module } from "@nestjs/common";
import { env } from "../env.js";
import { TripsModule } from "../trips/trips.module.js";
import { BachsProvider } from "./bachs.provider.js";
import { ContributionsController } from "./contributions.controller.js";
import { ContributionsService } from "./contributions.service.js";
import { PAYMENT_PROVIDER, type PaymentProvider, PaymentProviderError, WebhookError } from "./payment-provider.js";
import { RefundsController } from "./refunds.controller.js";
import { RefundsService } from "./refunds.service.js";
import { SpendingController } from "./spending.controller.js";
import { SpendingService } from "./spending.service.js";
import { WebhooksController } from "./webhooks.controller.js";
import { WebhooksService } from "./webhooks.service.js";

// Without keys (local dev before setup), payments and webhooks fail clearly instead of calling Bachs
// unauthenticated or accepting unverifiable deliveries. Production refuses to boot without them.
const unconfigured: PaymentProvider = {
  name: "unconfigured",
  createCheckout: () => Promise.reject(new PaymentProviderError("BACHS_SECRET_KEY is not set", false)),
  parseWebhook: () => {
    throw new WebhookError("BACHS_WEBHOOK_SECRET is not set");
  },
};

@Module({
  imports: [TripsModule],
  controllers: [ContributionsController, WebhooksController, SpendingController, RefundsController],
  providers: [
    ContributionsService,
    WebhooksService,
    SpendingService,
    RefundsService,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: (): PaymentProvider =>
        env.BACHS_SECRET_KEY && env.BACHS_WEBHOOK_SECRET
          ? new BachsProvider(env.BACHS_SECRET_KEY, env.BACHS_BASE_URL, env.BACHS_WEBHOOK_SECRET)
          : unconfigured,
    },
  ],
})
export class PaymentsModule {}
