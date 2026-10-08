import { Controller, Delete, Get, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { Public } from "../auth/public.decorator.js";
import { CurrentMembership } from "./current-membership.decorator.js";
import { GroupMemberGuard, type Membership, RequireGroupRole } from "./group-member.guard.js";
import { InvitesService } from "./invites.service.js";

// Managing a group's link: admins only, for the whole controller.
@Controller("groups/:groupId/invites")
@UseGuards(GroupMemberGuard)
@RequireGroupRole("admin")
export class GroupInvitesController {
  constructor(private readonly invites: InvitesService) {}

  @Post()
  create(@CurrentMembership() { groupId }: Membership, @CurrentUserId() userId: string) {
    return this.invites.create(groupId, userId);
  }

  @Delete()
  @HttpCode(204)
  async revoke(@CurrentMembership() { groupId }: Membership) {
    await this.invites.revoke(groupId);
  }
}

// Using a link. The token in the URL is the permission: anyone holding a valid link may join.
@Controller("invites/:token")
export class InvitesController {
  constructor(private readonly invites: InvitesService) {}

  // Public: opened from WhatsApp before the person has logged in.
  @Public()
  @Get()
  preview(@Param("token") token: string) {
    return this.invites.preview(token);
  }

  @Post("accept")
  @HttpCode(200)
  accept(@Param("token") token: string, @CurrentUserId() userId: string) {
    return this.invites.accept(token, userId);
  }
}
