import { Body, Controller, Get, Param, Post, UseGuards } from "@nestjs/common";
import { type RecordSpend, recordSpendSchema } from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership, RequireGroupRole } from "../groups/group-member.guard.js";
import { SpendingService } from "./spending.service.js";

@Controller("groups/:groupId/trips/:tripId/spending")
@UseGuards(GroupMemberGuard)
export class SpendingController {
  constructor(private readonly spending: SpendingService) {}

  // The group owner holds the money and makes the bookings, so they record what was spent.
  @Post()
  @RequireGroupRole("admin")
  record(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(recordSpendSchema)) body: RecordSpend,
  ) {
    return this.spending.record(groupId, tripId, userId, body);
  }

  @Get()
  list(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.spending.list(groupId, tripId, userId);
  }
}
