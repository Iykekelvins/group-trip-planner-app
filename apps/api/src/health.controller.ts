import { Controller, Get } from "@nestjs/common";

// Render pings this to know the server is up. It never touches the database,
// so health checks don't keep the free Neon database awake.
@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok" };
  }
}
