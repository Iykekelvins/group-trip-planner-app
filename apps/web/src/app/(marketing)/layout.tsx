import Link from "next/link";
import { buttonStyles } from "@/components/button-styles";
import { Logo } from "@/components/logo";
import { TAGLINE } from "@/lib/site";
import { ScrollToTopOnReload } from "./_components/scroll-to-top-on-reload";

// The public site (landing and privacy). App screens have their own layouts. Route groups
// (folders in parentheses) don't appear in the URL.
const SECTIONS = [
  { href: "/#the-trip", label: "The trip" },
  { href: "/#the-money", label: "The money" },
  { href: "/#faq", label: "Travel notes" },
];

const linkStyle = "transition-colors hover:text-text";

export default function MarketingLayout({ children }: LayoutProps<"/">) {
  return (
    <>
      <header className="sticky top-0 z-10 border-b-2 border-dashed border-border bg-ground/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href="/" aria-label="Group Trips home" className="rounded-lg focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-primary">
            <Logo />
          </Link>
          <nav aria-label="Sections" className="hidden items-center gap-8 font-mono text-xs font-bold tracking-widest text-muted uppercase md:flex">
            {SECTIONS.map((s) => (
              <Link key={s.href} href={s.href} className={linkStyle}>
                {s.label}
              </Link>
            ))}
          </nav>
          {/* /groups sends logged-out visitors to /login, and takes logged-in ones straight in. */}
          <Link href="/groups" className={buttonStyles({ size: "sm" })}>
            Get started
          </Link>
        </div>
      </header>

      {/* overflow-x-clip: cards sliding in from the side and stamps landing (globals.css) briefly
          reach past the edge, which mustn't make the page scroll sideways. "clip", not "hidden",
          so the sticky header still works. */}
      <main className="flex-1 overflow-x-clip">{children}</main>
      <ScrollToTopOnReload />

      <footer className="border-t-2 border-dashed border-border">
        <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-12 sm:px-6 md:flex-row md:items-end md:justify-between">
          <div className="flex flex-col gap-3">
            <Logo />
            <p className="max-w-xs text-muted">{TAGLINE} For friends who travel together.</p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-3 font-mono text-xs font-bold tracking-widest text-muted uppercase">
            {SECTIONS.map((s) => (
              <Link key={s.href} href={s.href} className={linkStyle}>
                {s.label}
              </Link>
            ))}
            <Link href="/privacy" className={linkStyle}>
              Privacy
            </Link>
            <Link href="/login" className={linkStyle}>
              Log in
            </Link>
          </nav>
        </div>
      </footer>
    </>
  );
}
