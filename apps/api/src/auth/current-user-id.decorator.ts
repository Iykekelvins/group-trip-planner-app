import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { AuthedRequest } from "./auth.guard.js";

// The logged-in user's id, set by AuthGuard. Usage: handler(@CurrentUserId() userId: string)
export const CurrentUserId = createParamDecorator((_: unknown, context: ExecutionContext): string => {
  const { userId } = context.switchToHttp().getRequest<AuthedRequest>();
  // Only reachable on a @Public() route, which is a programming mistake, not a client error.
  if (!userId) throw new Error("CurrentUserId used on a route without AuthGuard protection");
  return userId;
});
