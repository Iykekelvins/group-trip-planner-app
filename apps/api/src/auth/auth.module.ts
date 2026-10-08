import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { LoginCodeMailer } from "./login-code-mailer.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, LoginCodeMailer],
})
export class AuthModule {}
