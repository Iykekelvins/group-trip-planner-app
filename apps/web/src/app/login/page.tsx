import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in · Group Trips" };

export default function LoginPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-4 py-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Log in or sign up</h1>
        <p className="text-zinc-600 dark:text-zinc-400">No password: we&apos;ll email you a code.</p>
      </div>
      <LoginForm />
    </main>
  );
}
