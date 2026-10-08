import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import { type UpdateMilestones, updateMilestonesSchema, type UpdateSplit, updateSplitSchema } from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership } from "../groups/group-member.guard.js";
import { FundingService } from "./funding.service.js";

@Controller("groups/:groupId/trips/:tripId/funding")
@UseGuards(GroupMemberGuard)
export class FundingController {
  constructor(private readonly funding: FundingService) {}

  @Get()
  plan(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.funding.getPlan(groupId, tripId, userId);
  }

  // Where everyone stands once funding has started: each person, each milestone, and the pot.
  @Get("progress")
  progress(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.funding.getProgress(groupId, tripId, userId);
  }

  // Validates the plan, freezes everyone's share and moves the trip to "funding".
  @Post("start")
  @HttpCode(200)
  start(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.funding.startFunding(groupId, tripId, userId);
  }

  @Put("split")
  setSplit(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(updateSplitSchema)) body: UpdateSplit,
  ) {
    return this.funding.setSplit(groupId, tripId, userId, body);
  }

  @Put("milestones")
  setMilestones(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(updateMilestonesSchema)) body: UpdateMilestones,
  ) {
    return this.funding.setMilestones(groupId, tripId, userId, body);
  }
}
