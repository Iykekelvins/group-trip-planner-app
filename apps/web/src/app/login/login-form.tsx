"use client";

import { type ComponentProps, useActionState } from "react";
import { login } from "./actions";
import { initialLoginState } from "./login-state";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initialLoginState);

  return (
    <form action={action} className="flex flex-col gap-4">
      {!state.sent ? (
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          errors={state.issues?.email}
        />
      ) : (
        <>
          <p className="text-zinc-600 dark:text-zinc-400">
            We sent a 6-digit code to <strong className="text-zinc-900 dark:text-zinc-100">{state.email}</strong>. It
            expires in 10 minutes.
          </p>
          <Field
            label="Code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            defaultValue={state.code}
            errors={state.issues?.code}
          />
          {state.needsName && (
            <>
              <p className="text-zinc-600 dark:text-zinc-400">Welcome! You&apos;re new here: what should your group call you?</p>
              <Field label="Your name" name="name" autoComplete="name" maxLength={80} required autoFocus errors={state.issues?.name} />
            </>
          )}
        </>
      )}

      {state.message && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="h-12 rounded-lg bg-zinc-900 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? "Please wait…" : !state.sent ? "Email me a code" : state.needsName ? "Create account" : "Log in"}
      </button>

      {state.sent && (
        // formNoValidate: going back shouldn't require filling in the code first.
        <button
          type="submit"
          name="intent"
          value="restart"
          formNoValidate
          disabled={pending}
          className="h-12 rounded-lg text-sm text-zinc-600 underline-offset-4 hover:underline dark:text-zinc-400"
        >
          Use a different email
        </button>
      )}
    </form>
  );
}

function Field({ label, name, errors, ...input }: ComponentProps<"input"> & { label: string; name: string; errors?: string[] }) {
  const errorId = `${name}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-medium">
        {label}
      </label>
      {/* text-base (16px) stops iOS Safari zooming in when the input is focused. */}
      <input
        id={name}
        name={name}
        aria-invalid={errors ? true : undefined}
        aria-describedby={errors ? errorId : undefined}
        className="h-12 rounded-lg border border-zinc-300 bg-white px-3 text-base outline-none focus:border-zinc-900 focus:ring-2 focus:ring-zinc-900/10 aria-invalid:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:focus:border-zinc-100 dark:focus:ring-zinc-100/10"
        {...input}
      />
      {errors && (
        <p id={errorId} className="text-sm text-red-700 dark:text-red-400">
          {errors.join(". ")}
        </p>
      )}
    </div>
  );
}
