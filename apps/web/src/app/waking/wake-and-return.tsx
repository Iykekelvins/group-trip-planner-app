"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { buttonStyles } from "@/components/button-styles";
import { safeNext } from "@/lib/safe-next";

// Waits for the API (/wake answers once it's up), then returns to ?next=. A full page load, not a
// client navigation: the proxy has to run again to refresh the login.
async function wake(): Promise<boolean> {
  const res = await fetch("/wake", { cache: "no-store" }).catch(() => null);
  if (!res?.ok) return false;
  location.replace(safeNext(new URLSearchParams(location.search).get("next")) ?? "/groups");
  return true;
}

export function WakeAndReturn() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void wake().then((ok) => setFailed(!ok));
  }, []);

  if (failed) {
    return (
      <div className="flex flex-col gap-3">
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
          The server didn&apos;t answer. It may be having a moment: try again shortly.
        </p>
        <button
          type="button"
          onClick={() => {
            setFailed(false);
            void wake().then((ok) => setFailed(!ok));
          }}
          className={buttonStyles({ className: "self-start" })}
        >
          Try again
        </button>
      </div>
    );
  }
  return (
    <p role="status" className="flex items-center gap-2 text-sm font-semibold">
      <LoaderCircle size={18} aria-hidden="true" className="text-accent motion-safe:animate-spin" />
      Starting up…
    </p>
  );
}
