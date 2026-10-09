"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

// Reloading a public page starts at the top, the way people expect from a landing page.
// Two things would otherwise stop it:
// 1. The browser restoring the old scroll position: turned off while on these pages (the app's
//    own screens keep normal restoration).
// 2. A #section left in the address by a nav link, which the reload jumps back to. So section
//    links on the current page scroll there without changing the address, and a #section arriving
//    from another page (privacy → /#faq) is dropped once Next has scrolled to it. Checking for a
//    "reload" isn't enough on its own: Firefox reports reloading a #section URL as a plain visit.
export function ScrollToTopOnReload() {
  const pathname = usePathname();

  useEffect(() => {
    const previous = history.scrollRestoration;
    history.scrollRestoration = "manual";

    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    if (navigation?.type === "reload") {
      if (location.hash) clearHash();
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    // Capture phase, so this runs before Next's <Link> handler (which skips prevented clicks).
    const onClick = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href*='#']");
      if (!(link instanceof HTMLAnchorElement) || link.pathname !== location.pathname || !link.hash) return;
      const section = document.getElementById(decodeURIComponent(link.hash.slice(1)));
      if (!section) return;
      event.preventDefault();
      section.scrollIntoView(); // smooth unless reduced motion (globals.css), honouring scroll-mt-*
    };
    document.addEventListener("click", onClick, { capture: true });

    return () => {
      history.scrollRestoration = previous;
      document.removeEventListener("click", onClick, { capture: true });
    };
  }, []);

  // A #section that arrived with a page change (privacy → /#faq). Both pages share this layout, so
  // this reruns per page rather than per mount. Next has already scrolled to the section by now.
  useEffect(() => {
    if (location.hash) clearHash();
  }, [pathname]);

  return null;
}

function clearHash() {
  // Keeps Next's own history state; only the address changes.
  history.replaceState(history.state, "", location.pathname + location.search);
}
