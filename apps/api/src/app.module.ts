import { Module } from "@nestjs/common";
import { APP_FILTER, APP_GUARD } from "@nestjs/core";
import { AuthGuard } from "./auth/auth.guard.js";
import { AuthModule } from "./auth/auth.module.js";
import { ApiExceptionFilter } from "./common/api-exception.filter.js";
import { DbModule } from "./db/db.module.js";
import { GroupsModule } from "./groups/groups.module.js";
import { HealthController } from "./health.controller.js";
import { PaymentsModule } from "./payments/payments.module.js";
import { TripsModule } from "./trips/trips.module.js";
import { UsersModule } from "./users/users.module.js";

@Module({
  imports: [DbModule, AuthModule, UsersModule, GroupsModule, TripsModule, PaymentsModule],
  controllers: [HealthController],
  // Registered here rather than in main.ts so tests that build the app get them too.
  providers: [
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
    // Every route requires a logged-in user unless marked @Public().
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
