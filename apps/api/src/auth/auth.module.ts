import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { LoginCodeMailer } from "./login-code-mailer.js";
import { RefreshTokensService } from "./refresh-tokens.service.js";

@Module({
  controllers: [AuthController],
  providers: [AuthService, LoginCodeMailer, RefreshTokensService],
})
export class AuthModule {}
