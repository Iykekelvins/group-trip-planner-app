import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { type RecordRefund, recordRefundSchema } from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership, RequireGroupRole } from "../groups/group-member.guard.js";
import { RefundsService } from "./refunds.service.js";

@Controller("groups/:groupId/trips/:tripId/refunds")
@UseGuards(GroupMemberGuard)
export class RefundsController {
  constructor(private readonly refunds: RefundsService) {}

  // The group owner holds the money and sends refunds, so they record them (like spends).
  @Post()
  @RequireGroupRole("admin")
  record(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(recordRefundSchema)) body: RecordRefund,
  ) {
    return this.refunds.record(groupId, tripId, userId, body);
  }

  @Get()
  list(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.refunds.list(groupId, tripId, userId);
  }
}
