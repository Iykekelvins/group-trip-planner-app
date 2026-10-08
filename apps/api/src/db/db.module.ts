import { Global, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { env } from "../env.js";
import { createDb, type Db } from "./client.js";

export const DB = Symbol("DB");

// Global so any service can inject the database with @Inject(DB) without importing this module.
@Global()
@Module({
  providers: [{ provide: DB, useFactory: () => createDb(env.DATABASE_URL) }],
  exports: [DB],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(DB) private readonly db: Db) {}

  // Close pooled connections on shutdown so Neon sees them end cleanly.
  async onApplicationShutdown() {
    await this.db.$client.end();
  }
}
