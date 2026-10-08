import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { type RequestCode, requestCodeSchema } from "@trip/shared";
import { ZodValidationPipe } from "../common/zod-validation.pipe.js";
import { AuthService } from "./auth.service.js";

@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  // Same answer whether or not the email has an account, so this can't be used to discover who's signed up.
  @Post("code")
  @HttpCode(202)
  async requestCode(@Body(new ZodValidationPipe(requestCodeSchema)) body: RequestCode) {
    await this.auth.requestCode(body.email);
    return { status: "sent" };
  }
}
