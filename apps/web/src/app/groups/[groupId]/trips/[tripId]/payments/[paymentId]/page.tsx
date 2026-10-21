import type { Contribution } from "@trip/shared";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Stamp } from "@/components/stamp";
import { apiAsUser } from "@/lib/auth";
import { formatNaira } from "@/lib/format";
import { CheckAgain } from "./check-again";

export const metadata: Metadata = { title: "Payment", robots: { index: false } };

type Props = PageProps<"/groups/[groupId]/trips/[tripId]/payments/[paymentId]">;

// Where the payment provider sends people back to. The payment is only "paid" once the provider's
// webhook has told the API, so this page shows what the API knows, and keeps checking meanwhile.
export default function PaymentPage({ params, searchParams }: Props) {
  return (
    <div className="mx-auto flex max-w-xl flex-col gap-8 px-4 py-8 sm:px-6 md:py-12">
      <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-neutral-soft motion-reduce:animate-none" />}>
        <Payment params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Payment({ params, searchParams }: Props) {
  const { groupId, tripId, paymentId } = await params;
  const { cancelled } = await searchParams;
  const tripHref = `/groups/${encodeURIComponent(groupId)}/trips/${encodeURIComponent(tripId)}`;
  // Only the person who made the payment can see it: anyone else gets "not found" from the API.
  const res = await apiAsUser<Contribution>(`${tripHref}/contributions/${encodeURIComponent(paymentId)}`);
  if (!res.ok) {
    if (res.status === 404 || res.status === 400) notFound();
    return (
      <p role="alert" className="rounded-2xl bg-danger-soft px-5 py-4 font-medium text-on-danger-soft">
        {res.error.message ?? "Couldn't load this payment."} Try reloading the page.
      </p>
    );
  }

  const payment = res.data;
  const view = (() => {
    switch (payment.status) {
      case "succeeded":
        return {
          stamp: { tone: "success", text: "Paid" },
          title: `${formatNaira(payment.amountPaid ?? payment.amountRequested)} received`,
          body:
            payment.amountPaid !== null && payment.amountPaid !== payment.amountRequested
              ? `You sent ${formatNaira(payment.amountPaid)} (you'd started a payment of ${formatNaira(payment.amountRequested)}). It all counts toward your share.`
              : "Thanks! It counts toward your share straight away.",
        } as const;
      case "failed":
      case "expired":
        return {
          stamp: { tone: "warning", text: payment.status === "failed" ? "Failed" : "Expired" },
          title: "That payment didn't go through",
          body: "No money was taken. You can try again from the trip.",
        } as const;
      default:
        return cancelled
          ? ({
              stamp: { tone: "ink", text: "Not paid" },
              title: "You left the checkout",
              body: "No money was taken. You can pay from the trip whenever you're ready.",
            } as const)
          : ({
              stamp: { tone: "accent", text: "Confirming" },
              title: "Confirming your payment",
              body: `${formatNaira(payment.amountRequested)}. This usually takes a few seconds once you've paid.`,
            } as const);
    }
  })();
  const waiting = payment.status === "pending" && !cancelled;

  return (
    <>
      <Link
        href={tripHref}
        className="inline-flex items-center gap-2 self-start font-mono text-xs font-bold tracking-widest text-muted uppercase transition-colors hover:text-text"
      >
        <ArrowLeft size={16} aria-hidden="true" /> Back to the trip
      </Link>

      {/* A receipt, like the budget: what the payment is and where it stands. */}
      <div className="drop-shadow-[0_18px_24px_rgb(22_27_51/0.1)]">
        <div className="zigzag-bottom flex flex-col gap-4 bg-surface px-6 pt-6 pb-12">
          <div className="flex items-start justify-between gap-4">
            <p className="font-mono text-xs font-bold tracking-widest uppercase">Payment</p>
            <Stamp tone={view.stamp.tone} tilt={-6} className="shrink-0">
              {view.stamp.text}
            </Stamp>
          </div>
          <h1 className="font-display text-3xl leading-tight font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
            {view.title}
          </h1>
          <p className="text-muted">{view.body}</p>
          {waiting && <CheckAgain />}
          {!waiting && (
            <Link href={tripHref} className={buttonStyles({ variant: payment.status === "succeeded" ? "primary" : "outline", className: "self-start" })}>
              Back to the trip
            </Link>
          )}
        </div>
      </div>
    </>
  );
}
