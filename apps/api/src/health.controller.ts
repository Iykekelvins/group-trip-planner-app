import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth/public.decorator.js";

// Render pings this to know the server is up. It never touches the database,
// so health checks don't keep the free Neon database awake.
@Public()
@Controller("health")
export class HealthController {
  @Get()
  check() {
    return { status: "ok" };
  }
}
