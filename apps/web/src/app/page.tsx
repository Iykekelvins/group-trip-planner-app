import type { AuthUser } from "@trip/shared";
import Link from "next/link";
import { Suspense } from "react";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth-actions";
import { accessToken } from "@/lib/session";

// Placeholder home until groups arrive: shows who's logged in, to prove the session works.
export default function Home() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-3 px-4">
      <h1 className="text-3xl font-semibold tracking-tight">Group Trips</h1>
      <p className="text-zinc-600 dark:text-zinc-400">Plan trips with friends, and fund them together.</p>
      {/* Reading cookies happens per request, so it streams in behind Suspense; the rest is static. */}
      <Suspense fallback={<p className="h-12 text-zinc-500">Checking your session…</p>}>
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
      <Link href="/login" className="flex h-12 items-center justify-center rounded-lg bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-900">
        Log in
      </Link>
    );
  }

  return (
    <form action={signOut} className="flex h-12 items-center justify-between gap-3">
      <p>
        Logged in as <strong>{me.data.name}</strong>
      </p>
      <button type="submit" className="text-sm text-zinc-600 underline underline-offset-4 dark:text-zinc-400">
        Log out
      </button>
    </form>
  );
}
