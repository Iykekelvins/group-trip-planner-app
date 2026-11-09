import { Module } from "@nestjs/common";
import { groupCreatorsProvider } from "../groups/group-creators.js";
import { UsersController } from "./users.controller.js";

@Module({
  controllers: [UsersController],
  providers: [groupCreatorsProvider],
})
export class UsersModule {}
