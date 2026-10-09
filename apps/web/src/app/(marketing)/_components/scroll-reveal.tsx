"use client";

import { useEffect } from "react";

// Plays the landing page's scroll-in motion in every browser. Elements marked `data-reveal="…"`
// (rise, left, right, pop, deal, stamp, print) get `data-revealed` the first time they enter the
// screen, and CSS (globals.css) animates the change. Content is only hidden once this has run
// (`reveal-ready` on <html>), so if JavaScript fails, everything simply shows.
// Uses IntersectionObserver rather than CSS scroll timelines: Firefox and older Safari don't
// support those, and silently showed a static page.
export function ScrollReveal() {
  useEffect(() => {
    // Reduced motion: leave everything in place.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const targets = document.querySelectorAll<HTMLElement>("[data-reveal]");
    // A receipt prints line by line: number its lines so each starts a little after the last.
    for (const receipt of document.querySelectorAll<HTMLElement>('[data-reveal="print"]')) {
      [...receipt.children].forEach((line, i) => (line as HTMLElement).style.setProperty("--line", String(i)));
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          entry.target.setAttribute("data-revealed", "");
          observer.unobserve(entry.target); // once only: scrolling back up doesn't replay it
        }
      },
      // Trigger a little before the element's top reaches the bottom fifth of the screen.
      { rootMargin: "0px 0px -15% 0px" },
    );

    // Anything already on screen (e.g. after a reload halfway down) shows straight away.
    for (const el of targets) {
      if (el.getBoundingClientRect().top < window.innerHeight * 0.85) el.setAttribute("data-revealed", "");
      else observer.observe(el);
    }
    document.documentElement.classList.add("reveal-ready");

    return () => observer.disconnect();
  }, []);

  return null;
}
