import type { AuthUser } from "@trip/shared";
import Link from "next/link";
import { Suspense } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Wordmark } from "@/components/wordmark";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth-actions";
import { accessToken } from "@/lib/session";

// Placeholder home until groups arrive: shows who's logged in, to prove the session works.
export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 px-4 py-10">
      <Wordmark />
      <p className="text-lg text-muted">Plan trips with friends, and fund them together.</p>
      {/* Reading cookies happens per request, so it streams in behind Suspense; the rest is static. */}
      <Suspense fallback={<div className="h-12 animate-pulse rounded-xl bg-neutral-soft motion-reduce:animate-none" />}>
        <Account />
      </Suspense>
    </main>
  );
}

async function Account() {
  const token = await accessToken();
  const me = token ? await api<AuthUser>("/me", { token }) : undefined;

  if (!me?.ok) {
    return (
      <Link href="/login" className={buttonStyles()}>
        Log in
      </Link>
    );
  }

  return (
    <form action={signOut} className="flex h-12 items-center justify-between gap-3 rounded-xl bg-primary-soft px-4 text-on-primary-soft">
      <p className="truncate">
        Logged in as <strong className="font-bold">{me.data.name}</strong>
      </p>
      <button type="submit" className="shrink-0 text-sm font-semibold underline underline-offset-4 hover:no-underline">
        Log out
      </button>
    </form>
  );
}
