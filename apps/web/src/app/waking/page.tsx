import type { Metadata } from "next";
import { Logo } from "@/components/logo";
import { WakeAndReturn } from "./wake-and-return";

export const metadata: Metadata = { title: "Waking up", robots: { index: false } };

// Where proxy.ts sends someone whose login needs refreshing while the API is asleep: refreshing
// would hold a blank tab for up to a minute. This explains the wait, then goes back to their page.
export default function WakingPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-4 py-10">
      <Logo />
      <div className="flex flex-col gap-4 rounded-3xl border-2 border-border bg-surface p-5 sm:p-7">
        <p className="font-mono text-xs font-bold tracking-[0.2em] text-on-accent-soft uppercase">Boarding soon</p>
        <h1 className="font-display text-4xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">
          Waking up the server
        </h1>
        <p className="text-muted">
          It&apos;s on a free plan that naps when nobody&apos;s using it. Starting up takes up to a minute, then you&apos;ll go
          straight back to your page.
        </p>
        <WakeAndReturn />
      </div>
    </main>
  );
}
