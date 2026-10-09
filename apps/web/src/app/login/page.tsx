import type { Metadata } from "next";
import { Wordmark } from "@/components/wordmark";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-8 px-4 py-10">
      <Wordmark />
      <div className="flex flex-col gap-6 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="font-display text-3xl font-bold tracking-tight">Log in or sign up</h1>
          <p className="text-muted">No password: we&apos;ll email you a code.</p>
        </div>
        <LoginForm />
      </div>
    </main>
  );
}
