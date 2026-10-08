import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { configureApp } from "./configure-app.js";
import { env } from "./env.js";

// rawBody: keeps the exact request bytes alongside the parsed JSON, for webhook signature checks.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { rawBody: true });
configureApp(app);
await app.listen(env.PORT);
console.log(`API listening on http://localhost:${env.PORT}`);
