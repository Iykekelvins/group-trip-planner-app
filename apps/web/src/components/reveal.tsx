"use client";

import { type ComponentPropsWithoutRef, createElement, type CSSProperties, useEffect, useState } from "react";

// One element of the landing page's scroll-in motion. It renders `data-reveal="<kind>"`, and the
// first time it enters the screen it adds `data-revealed`; CSS (globals.css) animates the change:
//   rise · left / right (a card placed from that side) · pop (a chat message) · deal (a ticket)
//   stamp (lands with a thump) · print (a receipt: its lines appear one by one)
// Each element manages only itself, after it has hydrated, so React owns every attribute change
// (a page-wide script touching elements before they hydrate caused hydration mismatches).
// IntersectionObserver works in every browser; CSS scroll timelines didn't (Firefox, older Safari).

export type RevealKind = "rise" | "left" | "right" | "pop" | "deal" | "stamp" | "print";

type RevealProps = ComponentPropsWithoutRef<"div"> & {
  kind: RevealKind;
  /** Stagger position among things that arrive together: 0 first, then 1, 2… */
  i?: number;
  as?: "div" | "li" | "p" | "span" | "details";
  /** For <details name="…"> (an exclusive accordion). */
  name?: string;
};

// One observer for the whole page, shared by every Reveal.
const callbacks = new Map<Element, () => void>();
let observer: IntersectionObserver | undefined;

function observe(el: Element, onReveal: () => void): () => void {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        // On screen, or already scrolled past (e.g. the page was reloaded halfway down).
        if (entry.isIntersecting || entry.boundingClientRect.bottom < 0) {
          callbacks.get(entry.target)?.();
          callbacks.delete(entry.target);
          observer?.unobserve(entry.target); // once only: scrolling back up doesn't replay it
        }
      }
    },
    // Trigger once the element is a little way up from the bottom of the screen.
    { rootMargin: "0px 0px -15% 0px" },
  );
  callbacks.set(el, onReveal);
  observer.observe(el);
  return () => {
    callbacks.delete(el);
    observer?.unobserve(el);
  };
}

export function Reveal({ kind, i = 0, as = "div", style, ...rest }: RevealProps) {
  // A callback ref kept in state: the effect runs once the element exists.
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!el) return;
    // Hidden states only apply once this has run (.reveal-ready), so without JavaScript
    // everything simply shows. Reduced motion is handled in CSS: no hidden states at all.
    document.documentElement.classList.add("reveal-ready");
    if (kind === "print") {
      // Number the receipt's lines so each prints a little after the one before.
      [...el.children].forEach((line, n) => (line as HTMLElement).style.setProperty("--line", String(n)));
    }
    return observe(el, () => setRevealed(true));
  }, [el, kind]);

  return createElement(as, {
    ...rest,
    ref: setEl,
    "data-reveal": kind,
    "data-revealed": revealed ? "" : undefined,
    style: { "--i": i, ...style } as CSSProperties,
  });
}
