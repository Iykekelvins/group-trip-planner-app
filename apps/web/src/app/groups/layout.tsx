import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { currentUser } from "@/lib/auth";
import { signOut } from "@/lib/auth-actions";

// The logged-in app's frame: a header with who you are and a way out, then the screen.
// proxy.ts has already sent logged-out visitors to /login before this renders.
export default function AppLayout({ children }: LayoutProps<"/groups">) {
  return (
    <>
      <header className="sticky top-0 z-10 border-b-2 border-dashed border-border bg-ground/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/groups"
            aria-label="Your groups"
            className="rounded-lg focus-visible:outline-3 focus-visible:outline-offset-4 focus-visible:outline-primary"
          >
            <Logo />
          </Link>
          {/* Who's logged in reads cookies, so it streams in; the rest of the header is static. */}
          <Suspense fallback={<div className="h-5 w-32 animate-pulse rounded bg-neutral-soft motion-reduce:animate-none" />}>
            <Account />
          </Suspense>
        </div>
      </header>
      <main className="flex-1">{children}</main>
    </>
  );
}

async function Account() {
  const user = await currentUser();
  return (
    <form action={signOut} className="flex min-w-0 items-center gap-4">
      <p className="truncate font-mono text-xs font-bold tracking-widest uppercase">
        <span className="sr-only">Logged in as </span>
        {user.name}
      </p>
      <button
        type="submit"
        className="shrink-0 text-sm font-semibold text-muted underline underline-offset-4 transition-colors hover:text-text"
      >
        Log out
      </button>
    </form>
  );
}
