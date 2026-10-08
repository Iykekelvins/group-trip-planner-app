import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { configureApp } from "./configure-app.js";
import { env } from "./env.js";

const app = await NestFactory.create<NestExpressApplication>(AppModule);
configureApp(app);
await app.listen(env.PORT);
console.log(`API listening on http://localhost:${env.PORT}`);
