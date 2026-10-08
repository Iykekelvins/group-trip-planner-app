import { Module } from "@nestjs/common";
import { AuthController } from "./auth.controller.js";
import { AuthService } from "./auth.service.js";
import { DEFAULT_LOGIN_CODE_LIMITS, LOGIN_CODE_LIMITS } from "./login-code-limits.js";
import { LoginCodeMailer } from "./login-code-mailer.js";
import { RefreshTokensService } from "./refresh-tokens.service.js";

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    LoginCodeMailer,
    RefreshTokensService,
    { provide: LOGIN_CODE_LIMITS, useValue: DEFAULT_LOGIN_CODE_LIMITS },
  ],
})
export class AuthModule {}
