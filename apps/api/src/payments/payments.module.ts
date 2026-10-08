import { Module } from "@nestjs/common";
import { env } from "../env.js";
import { TripsModule } from "../trips/trips.module.js";
import { BachsProvider } from "./bachs.provider.js";
import { ContributionsController } from "./contributions.controller.js";
import { ContributionsService } from "./contributions.service.js";
import { type PaymentProvider, PAYMENT_PROVIDER, PaymentProviderError } from "./payment-provider.js";

// Without a key (local dev before setup), paying fails clearly instead of calling Bachs unauthenticated.
// Production refuses to boot without a key (see env.ts).
const unconfigured: PaymentProvider = {
  name: "unconfigured",
  createCheckout: () => Promise.reject(new PaymentProviderError("BACHS_SECRET_KEY is not set", false)),
};

@Module({
  imports: [TripsModule],
  controllers: [ContributionsController],
  providers: [
    ContributionsService,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: (): PaymentProvider =>
        env.BACHS_SECRET_KEY ? new BachsProvider(env.BACHS_SECRET_KEY, env.BACHS_BASE_URL) : unconfigured,
    },
  ],
})
export class PaymentsModule {}
