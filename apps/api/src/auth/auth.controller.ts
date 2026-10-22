import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import {
  type RefreshTokenBody,
  type RequestCodeResponse,
  refreshTokenSchema,
  type RequestCode,
  requestCodeSchema,
  type VerifyCode,
  verifyCodeSchema,
} from "@trip/shared";
import { ClientIp } from "../common/client-ip.decorator.js";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { AuthService } from "./auth.service.js";
import { Public } from "./public.decorator.js";

// Public: these routes are how you get a token in the first place.
@Public()
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Same answer whether or not the email has an account, so this can't be used to discover who's signed up.
  @Post("code")
  @HttpCode(202)
  // In demo mode the code is in the response (see LoginCodeMailer); otherwise it's only emailed.
  async requestCode(
    @Body(new ZodValidationPipe(requestCodeSchema)) body: RequestCode,
    @ClientIp() ip: string,
  ): Promise<RequestCodeResponse> {
    const { demoCode } = await this.auth.requestCode(body.email, ip);
    return { status: "sent", ...(demoCode && { demoCode }) };
  }

  @Post("verify")
  @HttpCode(200)
  verifyCode(@Body(new ZodValidationPipe(verifyCodeSchema)) body: VerifyCode) {
    return this.auth.verifyCode(body);
  }

  @Post("refresh")
  @HttpCode(200)
  refresh(@Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenBody) {
    return this.auth.refresh(body.refreshToken);
  }

  @Post("logout")
  @HttpCode(204)
  async logout(@Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenBody) {
    await this.auth.logout(body.refreshToken);
  }
}
