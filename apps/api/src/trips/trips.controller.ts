import { Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from "@nestjs/common";
import {
  type CreateTrip,
  createTripSchema,
  type TransitionTrip,
  transitionTripSchema,
  type UpdateParticipants,
  updateParticipantsSchema,
  type UpdateTrip,
  updateTripSchema,
} from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership, RequireGroupRole } from "../groups/group-member.guard.js";
import { TripsService } from "./trips.service.js";

// Trips live inside a group: only its members get past the guard.
@Controller("groups/:groupId/trips")
@UseGuards(GroupMemberGuard)
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  // Only the group's organisers add trips: they look after the money the group collects. A member
  // who wants to run a trip is made an organiser first.
  @Post()
  @RequireGroupRole("admin")
  create(
    @CurrentMembership() { groupId }: Membership,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(createTripSchema)) body: CreateTrip,
  ) {
    return this.trips.create(groupId, userId, body);
  }

  @Get()
  list(@CurrentMembership() { groupId }: Membership) {
    return this.trips.listForGroup(groupId);
  }

  @Get(":tripId")
  get(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.trips.get(groupId, tripId, userId);
  }

  // Name, where and when, sent whole (PUT): leaving the dates out means "not fixed yet".
  @Put(":tripId")
  update(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(updateTripSchema)) body: UpdateTrip,
  ) {
    return this.trips.update(groupId, tripId, userId, body);
  }

  // Replaces the whole list of who's going (PUT: send the full list, not a change).
  @Put(":tripId/participants")
  updateParticipants(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(updateParticipantsSchema)) body: UpdateParticipants,
  ) {
    return this.trips.updateParticipants(groupId, tripId, userId, body.participantIds);
  }

  // Moves the trip along its lifecycle. Who may do what is decided by the state machine.
  @Post(":tripId/status")
  @HttpCode(200)
  changeStatus(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(transitionTripSchema)) body: TransitionTrip,
  ) {
    return this.trips.changeStatus(groupId, tripId, userId, body.to);
  }
}
