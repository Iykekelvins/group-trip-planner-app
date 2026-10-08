import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { type CreateGroup, createGroupSchema } from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "./current-membership.decorator.js";
import { GroupMemberGuard, type Membership } from "./group-member.guard.js";
import { GroupsService } from "./groups.service.js";

// Routes not about one existing group: create one, list mine.
@Controller("groups")
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Post()
  create(@CurrentUserId() userId: string, @Body(new ZodValidationPipe(createGroupSchema)) body: CreateGroup) {
    return this.groups.create(userId, body.name);
  }

  @Get()
  list(@CurrentUserId() userId: string) {
    return this.groups.listForUser(userId);
  }
}

// Every route about one group lives here. The guard is on the whole class,
// so a route added later is members-only without anyone remembering to protect it.
@Controller("groups/:groupId")
@UseGuards(GroupMemberGuard)
export class GroupController {
  constructor(private readonly groups: GroupsService) {}

  @Get()
  get(@CurrentMembership() membership: Membership) {
    return this.groups.getDetail(membership);
  }
}
