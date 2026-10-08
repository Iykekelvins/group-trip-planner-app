import { Module } from "@nestjs/common";
import { GroupController, GroupsController } from "./groups.controller.js";
import { GroupsService } from "./groups.service.js";
import { GroupInvitesController, InvitesController } from "./invites.controller.js";
import { InvitesService } from "./invites.service.js";
import { MembersController } from "./members.controller.js";
import { MembersService } from "./members.service.js";

@Module({
  controllers: [GroupsController, GroupController, GroupInvitesController, InvitesController, MembersController],
  providers: [GroupsService, InvitesService, MembersService],
})
export class GroupsModule {}
