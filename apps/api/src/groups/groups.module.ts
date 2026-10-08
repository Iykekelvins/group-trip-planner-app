import { Module } from "@nestjs/common";
import { GroupController, GroupsController } from "./groups.controller.js";
import { GroupsService } from "./groups.service.js";

@Module({
  controllers: [GroupsController, GroupController],
  providers: [GroupsService],
})
export class GroupsModule {}
