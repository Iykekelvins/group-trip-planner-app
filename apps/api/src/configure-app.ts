import type { NestExpressApplication } from "@nestjs/platform-express";
import { env } from "./env.js";

// App-level settings shared by main.ts and the test app, so tests run the same setup as production.
export function configureApp(app: NestExpressApplication): void {
  // Read the client's real IP from X-Forwarded-For, trusting only as many proxies as we really have.
  app.set("trust proxy", env.TRUST_PROXY_HOPS);
  app.enableShutdownHooks();
}
