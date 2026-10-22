"use client";

import { LoaderCircle } from "lucide-react";
import { useEffect, useState } from "react";

// A quick answer means the API is awake: nothing is shown.
const SLOW_MS = 2500;
// Render puts the API to sleep after 15 quiet minutes, so a tab coming back after a while checks
// again. Only while someone is looking at the page: nothing pings a server nobody's using.
const RECHECK_AFTER_MS = 10 * 60 * 1000;

// Explains the free server's cold start ("why is nothing loading?") while it wakes up.
export function WakeNotice() {
  const [waking, setWaking] = useState(false);

  useEffect(() => {
    // /waking is a whole page saying this already, and leaves with a full page load.
    if (location.pathname === "/waking") return;
    let lastCheck = 0;
    const check = async () => {
      if (Date.now() - lastCheck < RECHECK_AFTER_MS) return;
      lastCheck = Date.now();
      const slow = setTimeout(() => setWaking(true), SLOW_MS);
      try {
        await fetch("/wake", { cache: "no-store" });
      } catch {
        // Offline or the server's down: pages show their own errors, so just hide the notice.
      } finally {
        clearTimeout(slow);
        setWaking(false);
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return (
    // Always in the page, so screen readers announce the text when it appears.
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex justify-center">
      {waking && (
        <p className="flex max-w-md items-start gap-3 rounded-2xl border-2 border-border bg-surface px-4 py-3 text-sm text-text shadow-lg">
          <LoaderCircle size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-accent motion-safe:animate-spin" />
          <span>
            <span className="font-semibold">Waking up the server…</span> It naps when nobody&apos;s using it, so this can take
            up to a minute.
          </span>
        </p>
      )}
    </div>
  );
}
