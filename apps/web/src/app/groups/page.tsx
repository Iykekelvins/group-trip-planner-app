import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Logo } from "@/components/logo";
import { currentUser } from "@/lib/auth";
import { signOut } from "@/lib/auth-actions";

export const metadata: Metadata = { title: "Your groups" };

// Placeholder until the groups list arrives (next step): shows who's logged in.
export default function GroupsPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <Link href="/" aria-label="Group Trips home" className="self-start">
        <Logo />
      </Link>
      {/* Reading cookies happens per request, so it streams in behind Suspense; the rest is static. */}
      <Suspense fallback={<div className="h-12 animate-pulse rounded-xl bg-neutral-soft motion-reduce:animate-none" />}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const user = await currentUser();
  return (
    <form action={signOut} className="flex h-12 items-center justify-between gap-3 rounded-xl bg-primary-soft px-4 text-on-primary-soft">
      <p className="truncate">
        Logged in as <strong className="font-bold">{user.name}</strong>
      </p>
      <button type="submit" className="shrink-0 text-sm font-semibold underline underline-offset-4 hover:no-underline">
        Log out
      </button>
    </form>
  );
}
