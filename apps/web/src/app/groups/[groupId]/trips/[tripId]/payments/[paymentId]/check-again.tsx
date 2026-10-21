"use client";

import { RefreshCw } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { buttonStyles } from "@/components/button-styles";

const EVERY_MS = 3000;
const TRIES = 20; // about a minute; bank transfers can take longer, so then it's by hand

// While a payment is confirming: re-asks the server every few seconds for a minute (a confirmation
// arrives from the provider's webhook, not from the browser), then offers a button.
export function CheckAgain() {
  const router = useRouter();
  const [tries, setTries] = useState(0);
  const [checking, startChecking] = useTransition();

  useEffect(() => {
    if (tries >= TRIES) return;
    const timer = setTimeout(() => {
      router.refresh();
      setTries((t) => t + 1);
    }, EVERY_MS);
    return () => clearTimeout(timer);
  }, [tries, router]);

  if (tries < TRIES) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted">
        <RefreshCw size={16} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> Checking…
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted">Still waiting. Bank transfers can take a few minutes.</p>
      <button
        type="button"
        disabled={checking}
        onClick={() => startChecking(() => router.refresh())}
        className={buttonStyles({ variant: "outline", size: "sm", className: "self-start" })}
      >
        <RefreshCw size={16} aria-hidden="true" /> {checking ? "Checking…" : "Check again"}
      </button>
    </div>
  );
}
