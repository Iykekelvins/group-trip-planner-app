"use server";

import { type GroupSummary, issuesByField, type RequestCodeResponse, requestCodeSchema, verifyCodeSchema, type VerifyCodeResponse } from "@trip/shared";
import { redirect } from "next/navigation";
import { api } from "@/lib/api";
import { among, refusal } from "@/lib/refusal";
import { safeNext } from "@/lib/safe-next";
import { saveSession } from "@/lib/session";
import { visitorIp } from "@/lib/visitor-ip";
import { initialLoginState, type LoginState } from "./login-state";

// One action for both stages: before a code is sent it emails one, after that it checks it.
// The same Zod schemas the API uses run here first, so obvious mistakes skip the round trip.
export async function login(prev: LoginState, form: FormData): Promise<LoginState> {
  if (form.get("intent") === "restart") return initialLoginState;
  return prev.sent ? verify(prev, form) : send(form);
}

async function send(form: FormData): Promise<LoginState> {
  const email = String(form.get("email") ?? "");
  const parsed = requestCodeSchema.safeParse({ email });
  if (!parsed.success) return { ...initialLoginState, email, issues: issuesByField(parsed.error.issues) };

  // Counted against this visitor's IP, not this server's (which every visitor shares).
  const res = await api<RequestCodeResponse>("/auth/code", { method: "POST", body: parsed.data, clientIp: await visitorIp() });
  if (!res.ok) return { ...initialLoginState, email, ...refusal(res.error, "The code wasn't sent. Try again.", among("email")) };
  return { ...initialLoginState, email: parsed.data.email, sent: true, demoCode: res.data.demoCode };
}

async function verify(prev: LoginState, form: FormData): Promise<LoginState> {
  const code = String(form.get("code") ?? "");
  const name = String(form.get("name") ?? "").trim();
  const parsed = verifyCodeSchema.safeParse({ email: prev.email, code, name: name || undefined });
  if (!parsed.success) return { ...prev, code, message: undefined, issues: issuesByField(parsed.error.issues) };

  const res = await api<VerifyCodeResponse>("/auth/verify", { method: "POST", body: parsed.data });
  if (!res.ok) {
    // A right code for a new email: the API keeps the code unused, so ask for a name and retry.
    if (res.error.issues?.name && !prev.needsName) {
      return { ...prev, code, needsName: true, message: undefined, issues: undefined };
    }
    return { ...prev, code: prev.needsName ? code : undefined, ...refusal(res.error, "That didn't work. Try again.", among("code", "name")) };
  }

  await saveSession(res.data);
  const next = safeNext(form.get("next"));

  // They came from an invite's Join button: they've already said they want in, so join now and open
  // the group, rather than showing the invite again for a second tap. If that fails (the link has
  // expired or been turned off since), the invite page explains why.
  const invite = next?.match(/^\/invite\/([^/?#]+)$/);
  if (invite) {
    const joined = await api<GroupSummary>(`/invites/${invite[1]}/accept`, { method: "POST", token: res.data.accessToken });
    if (joined.ok) redirect(`/groups/${joined.data.id}`);
  }

  // Back to where they were headed, if that's somewhere on this site.
  redirect(next ?? "/groups");
}
