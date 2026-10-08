import { BadRequestException, Body, Controller, Get, Headers, Param, Post, UseGuards } from "@nestjs/common";
import { type ApiError, type StartContribution, startContributionSchema } from "@trip/shared";
import { z } from "zod";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership } from "../groups/group-member.guard.js";
import { ContributionsService } from "./contributions.service.js";

// A fresh random key per "Pay" tap, reused on retries of that tap.
const idempotencyKey = z.string().trim().min(16).max(100);

@Controller("groups/:groupId/trips/:tripId/contributions")
@UseGuards(GroupMemberGuard)
export class ContributionsController {
  constructor(private readonly contributions: ContributionsService) {}

  @Post()
  start(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Headers("idempotency-key") key: string | undefined,
    @Body(new ZodValidationPipe(startContributionSchema)) body: StartContribution,
  ) {
    const parsed = idempotencyKey.safeParse(key);
    if (!parsed.success) {
      throw new BadRequestException({
        error: "idempotency_key_required",
        message: "Send an Idempotency-Key header (a random value per payment attempt)",
      } satisfies ApiError);
    }
    return this.contributions.start(groupId, tripId, userId, parsed.data, body.amount);
  }

  @Get(":paymentId")
  get(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("paymentId") paymentId: string,
    @CurrentUserId() userId: string,
  ) {
    return this.contributions.get(groupId, tripId, paymentId, userId);
  }
}
