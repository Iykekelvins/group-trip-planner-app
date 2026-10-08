import { NestFactory } from "@nestjs/core";
import { AppModule } from "../app.module.js";

// Boots the real app on a random free port, so tests send real HTTP requests
// through routing, pipes, guards and the error filter, exactly like production.
export async function startTestApp() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, "127.0.0.1");
  const baseUrl = await app.getUrl();
  return { app, baseUrl };
}
