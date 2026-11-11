import { Body, Controller, Get, HttpCode, Inject, Post, UnauthorizedException } from "@nestjs/common";
import { type ApiError, type Me, type OrganiserInterest, organiserInterestSchema } from "@trip/shared";
import { eq } from "drizzle-orm";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import type { Db } from "../db/client.js";
import { DB } from "../db/db.module.js";
import { organiserInterest, users } from "../db/schema.js";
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
      .select({ id: users.id, name: users.name, email: users.email, interested: organiserInterest.userId })
      .from(users)
      .leftJoin(organiserInterest, eq(organiserInterest.userId, users.id))
      .where(eq(users.id, userId));
    // A valid token for a deleted account: treat as logged out.
    if (!user) throw new UnauthorizedException({ error: "unauthorized", message: "Please log in" } satisfies ApiError);
    const { interested, ...me } = user;
    return {
      ...me,
      // So the web app shows "start a group" only to those who can (the API checks again on create).
      canCreateGroups: mayCreateGroups(this.creators, me.email),
      wantsToOrganise: interested !== null,
    };
  }

  // "I'd like to organise trips": saved once per person (asking again keeps the first answer), for
  // the app owner to read and follow up on. Nothing is sent to anyone.
  @Post("me/organiser-interest")
  @HttpCode(204)
  async wantsToOrganise(
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(organiserInterestSchema)) body: OrganiserInterest,
  ): Promise<void> {
    await this.db
      .insert(organiserInterest)
      .values({ userId, tripKind: body.tripKind ?? null })
      .onConflictDoNothing();
  }
}
