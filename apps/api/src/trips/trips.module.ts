import { Module } from "@nestjs/common";
import { OptionsController } from "./options.controller.js";
import { OptionsService } from "./options.service.js";
import { TripsController } from "./trips.controller.js";
import { TripsService } from "./trips.service.js";

@Module({
  controllers: [TripsController, OptionsController],
  providers: [TripsService, OptionsService],
})
export class TripsModule {}
