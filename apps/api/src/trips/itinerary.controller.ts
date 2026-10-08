import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from "@nestjs/common";
import {
  type CreateItineraryItem,
  createItineraryItemSchema,
  type UpdateItineraryItem,
  updateItineraryItemSchema,
} from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership } from "../groups/group-member.guard.js";
import { ItineraryService } from "./itinerary.service.js";

@Controller("groups/:groupId/trips/:tripId/itinerary")
@UseGuards(GroupMemberGuard)
export class ItineraryController {
  constructor(private readonly itinerary: ItineraryService) {}

  @Get()
  list(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.itinerary.list(groupId, tripId, userId);
  }

  @Post()
  add(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(createItineraryItemSchema)) body: CreateItineraryItem,
  ) {
    return this.itinerary.add(groupId, tripId, userId, body);
  }

  @Patch(":itemId")
  update(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("itemId") itemId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(updateItineraryItemSchema)) body: UpdateItineraryItem,
  ) {
    return this.itinerary.update(groupId, tripId, itemId, userId, body);
  }

  @Delete(":itemId")
  @HttpCode(204)
  async remove(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("itemId") itemId: string,
    @CurrentUserId() userId: string,
  ) {
    await this.itinerary.remove(groupId, tripId, itemId, userId);
  }
}
