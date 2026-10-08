import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { GroupRequest, Membership } from "./group-member.guard.js";

// The caller's membership of the group in the URL, set by GroupMemberGuard.
export const CurrentMembership = createParamDecorator((_: unknown, context: ExecutionContext): Membership => {
  const { membership } = context.switchToHttp().getRequest<GroupRequest>();
  // Only reachable outside a GroupMemberGuard-protected controller: a programming mistake.
  if (!membership) throw new Error("CurrentMembership used on a route without GroupMemberGuard");
  return membership;
});
