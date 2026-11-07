import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import {
  type ApiError,
  type Contribution,
  MIN_CONTRIBUTION,
  memberProgress,
  scheduleFor,
  todayIn,
} from "@trip/shared";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { fundingMilestones, ledgerEntries, payments, tripShares, users } from "../db/schema.js";
import { env } from "../env.js";
import { nairaText } from "../money/naira-text.js";
import { towardShare } from "../money/toward-share.js";
import { GROUP_TIME_ZONE } from "../trips/funding.service.js";
import { TripsService } from "../trips/trips.service.js";
import { PAYMENT_PROVIDER, type PaymentProvider, PaymentProviderError } from "./payment-provider.js";

type PaymentRow = typeof payments.$inferSelect;

const toContribution = (p: PaymentRow): Contribution => ({
  paymentId: p.id,
  status: p.status,
  amountRequested: p.amountRequested,
  amountPaid: p.amountPaid,
  checkoutUrl: p.checkoutUrl,
});

const conflict = (error: string, message: string) => new ConflictException({ error, message } satisfies ApiError);

@Injectable()
export class ContributionsService {
  private readonly logger = new Logger(ContributionsService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
    private readonly trips: TripsService,
  ) {}

  // Starts (or, for a retry with the same key, resumes) a payment and returns where to pay.
  async start(groupId: string, tripId: string, userId: string, clientKey: string, amount?: number): Promise<Contribution> {
    const trip = await this.trips.findInGroup(groupId, tripId, userId);

    // 1. A retry of a request we've already seen: same payment back, never a second one.
    const existing = await this.findByClientKey(userId, clientKey);
    if (existing) return this.resume(existing, groupId, tripId, amount);

    // 2. Who can pay, and how much.
    if (trip.status !== "funding") throw conflict("not_funding", "This trip isn't collecting money right now");
    const [share] = await this.db
      .select({ amount: tripShares.amount })
      .from(tripShares)
      .where(and(eq(tripShares.tripId, tripId), eq(tripShares.userId, userId)));
    if (!share) {
      throw new ForbiddenException({ error: "not_going", message: "Only people going on the trip pay toward it" } satisfies ApiError);
    }
    const progress = memberProgress(share.amount, await this.schedule(tripId, share.amount), await this.paidSoFar(tripId, userId), todayIn(GROUP_TIME_ZONE));
    if (progress.remaining === 0) throw conflict("already_paid", "You've paid your full share");

    const chosen = amount ?? progress.nextDue?.amount ?? progress.remaining;
    const minimum = Math.min(MIN_CONTRIBUTION, progress.remaining);
    if (chosen > progress.remaining || chosen < minimum) {
      throw new BadRequestException({
        error: "validation",
        message: "Some fields are invalid",
        issues: { amount: [`Pay between ${nairaText(minimum)} and ${nairaText(progress.remaining)}`] },
      } satisfies ApiError);
    }

    // 3. Our record first. If two requests with the same key race, the unique index lets one
    //    insert; the other finds that row and carries on with it.
    const [inserted] = await this.db
      .insert(payments)
      .values({ tripId, userId, amountRequested: chosen, provider: this.provider.name, clientKey })
      .onConflictDoNothing()
      .returning();
    const payment = inserted ?? (await this.findByClientKey(userId, clientKey))!;

    // 4. Then the provider.
    return this.attachCheckout(payment, groupId);
  }

  // A member checks on their own payment (e.g. the "confirming..." page after paying).
  async get(groupId: string, tripId: string, paymentId: string, userId: string): Promise<Contribution> {
    await this.trips.findInGroup(groupId, tripId, userId);
    const notFound = new NotFoundException({ error: "not_found", message: "Payment not found" } satisfies ApiError);
    if (!z.uuid().safeParse(paymentId).success) throw notFound;
    const [payment] = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.id, paymentId), eq(payments.tripId, tripId), eq(payments.userId, userId)));
    if (!payment) throw notFound;
    return toContribution(payment);
  }

  private async resume(payment: PaymentRow, groupId: string, tripId: string, amount: number | undefined): Promise<Contribution> {
    // The same key must mean the same request. Reusing it for something different is a client bug,
    // and silently returning the old payment would hide it.
    if (payment.tripId !== tripId || (amount !== undefined && amount !== payment.amountRequested)) {
      throw conflict("idempotency_key_reused", "This Idempotency-Key was already used for a different payment");
    }
    if (payment.checkoutUrl || payment.status !== "pending") return toContribution(payment);
    // Our row exists but the provider call failed last time: try again, with the same reference.
    return this.attachCheckout(payment, groupId);
  }

  private async attachCheckout(payment: PaymentRow, groupId: string): Promise<Contribution> {
    const [user] = await this.db.select({ email: users.email }).from(users).where(eq(users.id, payment.userId));
    const paymentPage = `${env.WEB_URL}/groups/${groupId}/trips/${payment.tripId}/payments/${payment.id}`;

    let checkout;
    try {
      checkout = await this.provider.createCheckout({
        reference: payment.id,
        amount: payment.amountRequested,
        currency: "NGN",
        customerEmail: user?.email ?? null,
        successUrl: paymentPage,
        cancelUrl: `${paymentPage}?cancelled=1`,
        metadata: { payment_id: payment.id, trip_id: payment.tripId, user_id: payment.userId },
      });
    } catch (error) {
      if (!(error instanceof PaymentProviderError)) throw error;
      // The member sees a short message; the reason (Bachs' status and answer, never the key) goes
      // in the server log, so a refused payment can be diagnosed.
      this.logger.warn(`Checkout failed for payment ${payment.id}: ${error.message}`);
      // No Bachs keys on this server (local dev before setup): say so, rather than blaming Bachs.
      // (Production refuses to boot without them.)
      if (this.provider.name === "unconfigured") {
        throw new ServiceUnavailableException({
          error: "payments_not_set_up",
          message: "Payments aren't set up on this server yet: it has no Bachs keys.",
        } satisfies ApiError);
      }
      // The payment row stays pending without a checkout; the app retries with the same key.
      throw new BadGatewayException({
        error: "payment_provider_unavailable",
        message: "Couldn't reach the payment provider. Please try again.",
      } satisfies ApiError);
    }

    const [updated] = await this.db
      .update(payments)
      .set({ providerCheckoutId: checkout.checkoutId, checkoutUrl: checkout.checkoutUrl })
      .where(eq(payments.id, payment.id))
      .returning();
    return toContribution(updated!);
  }

  private async findByClientKey(userId: string, clientKey: string): Promise<PaymentRow | undefined> {
    const [payment] = await this.db
      .select()
      .from(payments)
      .where(and(eq(payments.userId, userId), eq(payments.clientKey, clientKey)));
    return payment;
  }

  // Everything the ledger says this member has put in (contributions, minus any refunds).
  private async paidSoFar(tripId: string, userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<string>`coalesce(sum(${ledgerEntries.amount}), 0)` })
      .from(ledgerEntries)
      .where(and(eq(ledgerEntries.tripId, tripId), eq(ledgerEntries.userId, userId), towardShare));
    // sum() of bigint comes back as a string (it may not fit a JS number); ours always does.
    return Number(row!.total);
  }

  private async schedule(tripId: string, share: number) {
    const milestones = await this.db
      .select({ id: fundingMilestones.id, dueOn: fundingMilestones.dueOn, cumulativeBps: fundingMilestones.cumulativeBps })
      .from(fundingMilestones)
      .where(eq(fundingMilestones.tripId, tripId))
      .orderBy(asc(fundingMilestones.dueOn));
    return scheduleFor(share, milestones);
  }
}
