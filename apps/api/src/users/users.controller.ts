import { Controller, Get, Inject, UnauthorizedException } from "@nestjs/common";
import type { ApiError, Me } from "@trip/shared";
import { eq } from "drizzle-orm";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { users } from "../db/schema.js";
import { GROUP_CREATORS, type GroupCreators, mayCreateGroups } from "../groups/group-creators.js";

@Controller()
export class UsersController {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(GROUP_CREATORS) private readonly creators: GroupCreators,
  ) {}

  @Get("me")
  async me(@CurrentUserId() userId: string): Promise<Me> {
    const [user] = await this.db
      .select({ id: users.id, name: users.name, email: users.email })
      .from(users)
      .where(eq(users.id, userId));
    // A valid token for a deleted account: treat as logged out.
    if (!user) throw new UnauthorizedException({ error: "unauthorized", message: "Please log in" } satisfies ApiError);
    // So the web app shows "start a group" only to those who can (the API checks again on create).
    return { ...user, canCreateGroups: mayCreateGroups(this.creators, user.email) };
  }
}
