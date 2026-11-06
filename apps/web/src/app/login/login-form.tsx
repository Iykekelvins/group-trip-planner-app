"use client";

import { useSearchParams } from "next/navigation";
import { useActionState, useRef } from "react";
import { buttonStyles } from "@/components/button-styles";
import { Field } from "@/components/field";
import { login } from "./actions";
import { initialLoginState } from "./login-state";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initialLoginState);
  // Where to go afterwards (?next=/invite/…). The action only follows it if it stays on this site.
  const next = useSearchParams().get("next") ?? "";
  const codeInput = useRef<HTMLInputElement>(null);

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="next" value={next} />
      {!state.sent ? (
        <Field
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          required
          defaultValue={state.email}
          errors={state.issues?.email}
        />
      ) : (
        <>
          {state.demoCode ? (
            // Demo mode: nothing was emailed, so the code is shown here instead.
            <div className="flex flex-col gap-3 rounded-2xl bg-accent-soft px-4 py-3 text-on-accent-soft sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm">
                <span className="font-semibold">Demo mode:</span> no email is sent yet. Your code for{" "}
                <span className="break-all">{state.email}</span> is{" "}
                <strong className="font-mono text-base font-bold tracking-[0.25em]">{state.demoCode}</strong>
              </p>
              <button
                type="button"
                onClick={() => {
                  if (codeInput.current) codeInput.current.value = state.demoCode ?? "";
                  codeInput.current?.focus();
                }}
                className="shrink-0 self-start text-sm font-bold underline underline-offset-4 hover:no-underline sm:self-auto"
              >
                Use it
              </button>
            </div>
          ) : (
            <p className="text-muted">
              We sent a 6-digit code to <strong className="font-semibold break-all text-text">{state.email}</strong>. It
              expires in 10 minutes. Not there? Check your spam folder.
            </p>
          )}
          <Field
            label="Code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            autoFocus
            ref={codeInput}
            defaultValue={state.code}
            errors={state.issues?.code}
            className="text-lg font-semibold tracking-[0.3em] tabular-nums"
          />
          {state.needsName && (
            <Field
              label="Your name"
              name="name"
              hint="Welcome! You're new here. Use your full name, so friends can tell you apart."
              placeholder="Tobi Adeyemi"
              autoComplete="name"
              maxLength={80}
              required
              autoFocus
              errors={state.issues?.name}
            />
          )}
        </>
      )}

      {state.message && (
        <p role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-sm font-medium text-on-danger-soft">
          {state.message}
        </p>
      )}

      <div className="flex flex-col gap-1">
        <button type="submit" disabled={pending} className={buttonStyles()}>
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
            className={buttonStyles({ variant: "quiet", size: "sm" })}
          >
            Use a different email
          </button>
        )}
      </div>
    </form>
  );
}
