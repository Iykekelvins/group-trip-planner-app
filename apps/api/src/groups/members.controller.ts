import { Controller, Delete, HttpCode, Param, Post, UseGuards } from "@nestjs/common";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { CurrentMembership } from "./current-membership.decorator.js";
import { GroupMemberGuard, type Membership, RequireGroupRole } from "./group-member.guard.js";
import { MembersService } from "./members.service.js";

@Controller("groups/:groupId/members")
@UseGuards(GroupMemberGuard)
export class MembersController {
  constructor(private readonly members: MembersService) {}

  // Declared before ":userId" so "me" isn't read as a user id.
  @Delete("me")
  @HttpCode(204)
  async leave(@CurrentMembership() { groupId }: Membership, @CurrentUserId() userId: string) {
    await this.members.leave(groupId, userId);
  }

  @Delete(":userId")
  @HttpCode(204)
  @RequireGroupRole("admin")
  async remove(@CurrentMembership() { groupId }: Membership, @Param("userId") userId: string) {
    await this.members.remove(groupId, userId);
  }

  @Post(":userId/admin")
  @HttpCode(204)
  @RequireGroupRole("admin")
  async makeAdmin(@CurrentMembership() { groupId }: Membership, @Param("userId") userId: string) {
    await this.members.makeAdmin(groupId, userId);
  }
}
