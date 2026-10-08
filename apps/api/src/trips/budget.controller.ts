import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, UseGuards } from "@nestjs/common";
import {
  type CreateBudgetItem,
  createBudgetItemSchema,
  type UpdateBudgetItem,
  updateBudgetItemSchema,
} from "@trip/shared";
import { CurrentUserId } from "../auth/current-user-id.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { CurrentMembership } from "../groups/current-membership.decorator.js";
import { GroupMemberGuard, type Membership } from "../groups/group-member.guard.js";
import { BudgetService } from "./budget.service.js";

@Controller("groups/:groupId/trips/:tripId/budget")
@UseGuards(GroupMemberGuard)
export class BudgetController {
  constructor(private readonly budget: BudgetService) {}

  @Get()
  get(@CurrentMembership() { groupId }: Membership, @Param("tripId") tripId: string, @CurrentUserId() userId: string) {
    return this.budget.get(groupId, tripId, userId);
  }

  @Post()
  add(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(createBudgetItemSchema)) body: CreateBudgetItem,
  ) {
    return this.budget.add(groupId, tripId, userId, body);
  }

  @Patch(":itemId")
  update(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("itemId") itemId: string,
    @CurrentUserId() userId: string,
    @Body(new ZodValidationPipe(updateBudgetItemSchema)) body: UpdateBudgetItem,
  ) {
    return this.budget.update(groupId, tripId, itemId, userId, body);
  }

  @Delete(":itemId")
  @HttpCode(204)
  async remove(
    @CurrentMembership() { groupId }: Membership,
    @Param("tripId") tripId: string,
    @Param("itemId") itemId: string,
    @CurrentUserId() userId: string,
  ) {
    await this.budget.remove(groupId, tripId, itemId, userId);
  }
}
