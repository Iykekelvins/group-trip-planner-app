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

export type GroupDetail = GroupSummary & {
  createdAt: string;
  members: GroupMember[];
};
