import { z } from "zod";

export const GROUP_ROLES = ["admin", "member"] as const;
export type GroupRole = (typeof GROUP_ROLES)[number];

export const createGroupSchema = z.object({
  name: z.string().trim().min(1, "Give the group a name").max(60),
});
export type CreateGroup = z.infer<typeof createGroupSchema>;

// A group as it appears in "my groups".
export type GroupSummary = {
  id: string;
  name: string;
  myRole: GroupRole;
  memberCount: number;
};

export type GroupMember = {
  id: string;
  name: string;
  role: GroupRole;
  joinedAt: string;
};

// Returned once, when an admin creates a link. Only a hash is stored, so it can't be shown again.
export type CreatedInvite = { token: string; expiresAt: string };

// What anyone holding the link sees before joining: deliberately minimal (no member names).
export type InvitePreview = { groupName: string; memberCount: number; expiresAt: string };

export type GroupDetail = GroupSummary & {
  createdAt: string;
  members: GroupMember[];
};
