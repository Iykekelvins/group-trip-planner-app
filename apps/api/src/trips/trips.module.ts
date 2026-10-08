import { Module } from "@nestjs/common";
import { BudgetController } from "./budget.controller.js";
import { BudgetService } from "./budget.service.js";
import { FundingController } from "./funding.controller.js";
import { FundingService } from "./funding.service.js";
import { ItineraryController } from "./itinerary.controller.js";
import { ItineraryService } from "./itinerary.service.js";
import { OptionsController } from "./options.controller.js";
import { OptionsService } from "./options.service.js";
import { TripsController } from "./trips.controller.js";
import { TripsService } from "./trips.service.js";

@Module({
  controllers: [TripsController, OptionsController, ItineraryController, BudgetController, FundingController],
  providers: [TripsService, OptionsService, ItineraryService, BudgetService, FundingService],
  // Payments look trips up through the same group-scoped door as everything else.
  exports: [TripsService],
})
export class TripsModule {}
