import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { configureApp } from "./configure-app.js";
import { env } from "./env.js";

// rawBody: keeps the exact request bytes alongside the parsed JSON, for webhook signature checks.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
configureApp(app);
if (env.NODE_ENV === "production" && env.EMAIL_MODE === "demo") {
  // Allowed on purpose (a free demo deployment), but never silently.
  new Logger("Security").warn(
    "EMAIL_MODE=demo in production: login codes are shown in the app, so anyone can log in as any email. " +
      "Fine for a demo with test data; switch to a real email service before real people use it.",
  );
}
await app.listen(env.PORT);
console.log(`API listening on http://localhost:${env.PORT}`);
