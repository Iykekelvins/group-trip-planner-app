import type { Metadata } from "next";
import Link from "next/link";
import { Logo } from "@/components/logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-4 py-10">
      <Link href="/" aria-label="Group Trips home" className="self-start">
        <Logo />
      </Link>
      <div className="flex flex-col gap-6 rounded-3xl border-2 border-border bg-surface p-5 sm:p-7">
        <div className="flex flex-col gap-2">
          <p className="font-mono text-xs font-bold tracking-[0.2em] text-on-accent-soft uppercase">Check-in</p>
          <h1 className="font-display text-4xl font-semibold tracking-tight [font-variation-settings:'SOFT'_100]">Log in or sign up</h1>
          <p className="text-muted">No password: we&apos;ll email you a code.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
