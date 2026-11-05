import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  SetMetadata,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { ApiError, GroupRole } from "@trip/shared";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { AuthedRequest } from "../auth/auth.guard.js";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { groupMembers } from "../db/schema.js";

export type Membership = { groupId: string; role: GroupRole };
export type GroupRequest = AuthedRequest & { membership?: Membership };

const REQUIRED_ROLE = "requiredGroupRole";
// Restricts a route inside a group controller to admins. Members get 403.
export const RequireGroupRole = (role: GroupRole) => SetMetadata(REQUIRED_ROLE, role);

// "Not found" for non-members, bad ids and missing groups alike: a non-member can't
// tell whether a group exists, so group ids can't be probed.
const notFound = () => new NotFoundException({ error: "not_found", message: "Group not found" } satisfies ApiError);

// Guards every route under /groups/:groupId. Runs after AuthGuard, so the user is known.
@Injectable()
export class GroupMemberGuard implements CanActivate {
  constructor(
    @Inject(DB) private readonly db: Db,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<GroupRequest>();
    // A malformed id would make Postgres throw (a 500); answer like any unknown group instead.
    const groupId = z.uuid().safeParse(req.params.groupId);
    if (!req.userId || !groupId.success) throw notFound();

    const [membership] = await this.db
      .select({ groupId: groupMembers.groupId, role: groupMembers.role })
      .from(groupMembers)
      .where(and(eq(groupMembers.groupId, groupId.data), eq(groupMembers.userId, req.userId)));
    if (!membership) throw notFound();

    const requiredRole = this.reflector.getAllAndOverride<GroupRole | undefined>(REQUIRED_ROLE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredRole === "admin" && membership.role !== "admin") {
      throw new ForbiddenException({ error: "forbidden", message: "Only the group's organisers can do that" } satisfies ApiError);
    }

    req.membership = membership;
    return true;
  }
}
