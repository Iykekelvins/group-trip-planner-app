import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { AuthModule } from "./auth/auth.module.js";
import { ApiExceptionFilter } from "./common/api-exception.filter.js";
import { DbModule } from "./db/db.module.js";
import { HealthController } from "./health.controller.js";

@Module({
  imports: [DbModule, AuthModule],
  controllers: [HealthController],
  // Registered here rather than in main.ts so tests that build the app get it too.
  providers: [{ provide: APP_FILTER, useClass: ApiExceptionFilter }],
})
export class AppModule {}
