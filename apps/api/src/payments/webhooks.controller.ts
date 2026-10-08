import { BadRequestException, Controller, Headers, HttpCode, Post, Req } from "@nestjs/common";
import type { RawBodyRequest } from "@nestjs/common";
import type { ApiError } from "@trip/shared";
import type { Request } from "express";
import { Public } from "../auth/public.decorator.js";
import { WebhookError, type WebhookHeaders } from "./payment-provider.js";
import { WebhooksService } from "./webhooks.service.js";

// Bachs calls this; no user is logged in. @Public() skips the login check, and the signature check
// inside takes its place: only someone holding the webhook secret can produce a valid delivery.
@Public()
@Controller("webhooks")
export class WebhooksController {
  constructor(private readonly webhooks: WebhooksService) {}

  // 200: handled (including events we deliberately ignore, and repeats), so the provider stops.
  // 400: refused (bad signature, too old, unreadable); retrying the same delivery won't help.
  // 500 (any other error): our fault, e.g. the database is down; the provider retries later.
  @Post("bachs")
  @HttpCode(200)
  async bachs(@Req() req: RawBodyRequest<Request>, @Headers() headers: WebhookHeaders) {
    // The exact bytes Bachs signed; the parsed JSON body can't be used to check the signature.
    if (!req.rawBody) throw new Error("Raw body missing: the app must be created with { rawBody: true }");
    try {
      await this.webhooks.handle(req.rawBody, headers);
    } catch (error) {
      if (error instanceof WebhookError) {
        throw new BadRequestException({ error: "invalid_webhook", message: error.message } satisfies ApiError);
      }
      throw error;
    }
    return { received: true };
  }
}
