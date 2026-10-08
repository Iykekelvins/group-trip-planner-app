import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import { type CreateTripOption, createTripOptionSchema } from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership } from "../groups/group-member.guard.js";
import { OptionsService } from "./options.service.js";

@Controller("groups/:groupId/trips/:tripId/options")
@UseGuards(GroupMemberGuard)
export class OptionsController {
  constructor(private readonly options: OptionsService) {}

  @Post()
  add(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(createTripOptionSchema)) body: CreateTripOption,
  ) {
    return this.options.add(groupId, tripId, userId, body);
  }

  @Get()
  list(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.options.list(groupId, tripId, userId);
  }

  // PUT/DELETE on "my vote" makes both directions naturally repeatable.
  @Put(":optionId/vote")
  @HttpCode(204)
  async vote(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("optionId") optionId: string,
    @CurrentUserId() userId: string,
  ) {
    await this.options.vote(groupId, tripId, optionId, userId, true);
  }

  @Delete(":optionId/vote")
  @HttpCode(204)
  async unvote(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("optionId") optionId: string,
    @CurrentUserId() userId: string,
  ) {
    await this.options.vote(groupId, tripId, optionId, userId, false);
  }
}
