import type { CreatedInvite, GroupSummary } from "@trip/shared";
import { signUp, type TestUser } from "./client.js";
import type { CapturingMailer } from "./start-test-app.js";

// A group created by "Ada" (its admin), joined via a real invite by each of `memberNames`.
export async function createGroup(baseUrl: string, mailer: CapturingMailer, ...memberNames: string[]) {
  const admin = await signUp(baseUrl, mailer, "Ada");
  const { body: group } = await admin.post<GroupSummary>("/groups", { name: "Crew" });
  const { body: invite } = await admin.post<CreatedInvite>(`/groups/${group.id}/invites`);
  const members: TestUser[] = [];
  for (const name of memberNames) {
    const member = await signUp(baseUrl, mailer, name);
    await member.post(`/invites/${invite.token}/accept`);
    members.push(member);
  }
  return { group, admin, members };
}
