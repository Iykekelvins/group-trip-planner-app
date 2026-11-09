import { Inject, Injectable, Logger } from "@nestjs/common";
import { CURRENCY, checkTransition } from "@trip/shared";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db, Tx } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { ledgerEntries, payments, trips, tripShares, webhookEvents } from "../db/schema.js";
import { towardShare } from "../money/toward-share.js";
import { PAYMENT_PROVIDER, type PaymentEvent, type PaymentProvider, type WebhookHeaders } from "./payment-provider.js";

type Outcome = "credited" | "already_credited" | "marked" | "unchanged" | "unknown_payment" | "wrong_currency" | "ignored";

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
  ) {}

  // Verifies and acts on one delivery. Throws WebhookError for deliveries to refuse (400); any other
  // error means WE failed (500), so the provider retries later.
  async handle(rawBody: Buffer, headers: WebhookHeaders): Promise<{ duplicate: boolean; outcome?: Outcome }> {
    const event = this.provider.parseWebhook(rawBody, headers);

    return this.db.transaction(async (tx) => {
      // Claim the event id FIRST, in the same transaction as acting on it. A repeat delivery's insert
      // conflicts and does nothing. If a parallel delivery of the same event is mid-way, Postgres
      // makes this insert wait for it: if it commits we skip; if it rolls back we proceed.
      const [claimed] = await tx
        .insert(webhookEvents)
        .values({
          provider: this.provider.name,
          eventId: event.eventId,
          type: event.type,
          outcome: "processing",
          payload: JSON.parse(rawBody.toString("utf8")) as unknown,
        })
        .onConflictDoNothing()
        .returning({ id: webhookEvents.id });
      if (!claimed) return { duplicate: true };

      const outcome = await this.apply(tx, event);
      await tx.update(webhookEvents).set({ outcome }).where(eq(webhookEvents.id, claimed.id));
      if (outcome === "unknown_payment" || outcome === "wrong_currency") {
        // Not an error for the provider (retrying won't change it), but someone should look.
        this.logger.warn(`Webhook ${event.eventId} (${event.type}): ${outcome}`);
      }
      return { duplicate: false, outcome };
    });
  }

  private async apply(tx: Tx, event: PaymentEvent): Promise<Outcome> {
    if (event.kind === "ignored") return "ignored";

    // The reference is our payment id. Anything else (e.g. payments from the Phase 1 spike on the
    // same Bachs account) isn't ours to act on.
    const paymentId = event.reference && z.uuid().safeParse(event.reference).success ? event.reference : null;
    const [payment] = paymentId
      ? await tx.select().from(payments).where(eq(payments.id, paymentId)).for("no key update")
      : [];
    if (!payment) return "unknown_payment";

    if (event.kind === "payment_failed" || event.kind === "checkout_expired") {
      // Only a pending payment can fail or expire. A late "expired" must never undo money received.
      const [changed] = await tx
        .update(payments)
        .set({ status: event.kind === "payment_failed" ? "failed" : "expired", completedAt: new Date() })
        .where(and(eq(payments.id, payment.id), eq(payments.status, "pending")))
        .returning({ id: payments.id });
      return changed ? "marked" : "unchanged";
    }

    // Money arrived. v1 trips are single-currency: anything else needs a human, not a guess.
    if (event.currency !== CURRENCY) return "wrong_currency";

    // Lock the trip BEFORE writing the ledger. Credits to the same trip then take turns, so the
    // "is everyone paid?" check below always sees the other's committed credit. NO KEY UPDATE, not
    // UPDATE: inserting a ledger row takes a light "key share" lock on its trip (the foreign-key
    // check), which FOR UPDATE conflicts with. Two webhooks each holding one and waiting for the
    // other is a deadlock; NO KEY UPDATE doesn't conflict with it.
    const [trip] = await tx
      .select({ status: trips.status })
      .from(trips)
      .where(eq(trips.id, payment.tripId))
      .for("no key update");

    // The ledger first: what arrived (+). The unique (payment_id, kind) index means a payment is
    // credited once, ever. If a DIFFERENT event already credited it (e.g. "underpaid", then a later
    // "succeeded" for the same charge), the first credit stands and nothing below changes, so the
    // payment row can never disagree with the ledger. A second payment for the balance is the way
    // to pay more.
    // Who paid Bachs' fee decides what counts. Fee on top (the payer paid it): what arrived includes
    // the fee, which never reaches the trip, so the share gets what arrived minus the fee (normally
    // exactly what they meant to pay), and the trip has no fee to carry. Fee taken from what we
    // receive: the share gets everything they paid, and the trip carries the fee as its own entry.
    const { credit, fee, tripPaysFee } = this.creditFor(event, payment.amountRequested);
    if (credit <= 0) {
      this.logger.warn(`Webhook ${event.eventId}: nothing to credit after the fee (paid ${event.amountPaid}, fee ${fee})`);
      return "unchanged";
    }
    const [credited] = await tx
      .insert(ledgerEntries)
      .values({ tripId: payment.tripId, userId: payment.userId, kind: "contribution", amount: credit, paymentId: payment.id })
      .onConflictDoNothing()
      .returning({ id: ledgerEntries.id });
    if (!credited) return "already_credited";

    // The provider's cut, when it came out of what we received: its own (negative) entry, so the
    // trip's pot is what actually arrived net.
    if (tripPaysFee && fee && fee > 0) {
      await tx
        .insert(ledgerEntries)
        .values({ tripId: payment.tripId, kind: "processing_fee", amount: -fee, paymentId: payment.id });
    }

    // Money wins: a success counts even if the checkout was already marked expired or failed.
    await tx
      .update(payments)
      .set({
        status: "succeeded",
        // What counts toward the share (the ledger's credit), and Bachs' fee whoever paid it.
        amountPaid: credit,
        fee,
        providerPaymentId: event.providerPaymentId,
        completedAt: new Date(),
      })
      .where(eq(payments.id, payment.id));

    if (trip?.status === "funding") await this.markFundedIfComplete(tx, payment.tripId);
    return "credited";
  }

  // How much of a payment counts toward the payer's share, and who carries Bachs' fee (see apply).
  private creditFor(
    event: Extract<PaymentEvent, { kind: "payment_succeeded" }>,
    amountRequested: number,
  ): { credit: number; fee: number | null; tripPaysFee: boolean } {
    if (!event.customerPaidFee) return { credit: event.amountPaid, fee: event.fee, tripPaysFee: true };
    // Bachs doesn't report a customer-paid fee (processing_fee is null): it's what the payer was
    // asked for beyond our amount. Without that total nothing tells fee from payment, so all of it
    // is credited and flagged for a human to check.
    if (event.amountCharged === null) {
      this.logger.warn(`Webhook ${event.eventId}: customer paid the fee, but the total charged is missing; credited all of it`);
      return { credit: event.amountPaid, fee: null, tripPaysFee: false };
    }
    const fee = Math.max(0, event.amountCharged - amountRequested);
    return { credit: event.amountPaid - fee, fee, tripPaysFee: false };
  }

  // The app (the "system" actor) moves a trip to "funded" once every person has paid their full
  // share. Must run with the trip row locked (see apply): two people's last payments credited at
  // the same moment, each unable to see the other's credit, would both conclude "someone still
  // owes" and the trip would never be marked funded.
  private async markFundedIfComplete(tx: Tx, tripId: string): Promise<void> {
    if (!checkTransition("funding", "funded", "system").ok) return;

    // Compare-and-set, with "nobody still owes" checked by the database in the same statement.
    await tx
      .update(trips)
      .set({ status: "funded" })
      .where(
        and(
          eq(trips.id, tripId),
          eq(trips.status, "funding"),
          sql`not exists (
            select 1 from ${tripShares}
            where ${tripShares.tripId} = ${tripId}
              and ${tripShares.amount} > coalesce((
                select sum(${ledgerEntries.amount}) from ${ledgerEntries}
                where ${ledgerEntries.tripId} = ${tripId} and ${ledgerEntries.userId} = ${tripShares.userId} and ${towardShare}
              ), 0)
          )`,
        ),
      );
  }
}
