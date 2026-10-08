import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import type { ApiError } from "@trip/shared";
import type { Request } from "express";
import { IS_PUBLIC } from "./public.decorator.js";
import { verifyAccessToken } from "./tokens.js";

export type AuthedRequest = Request & { userId?: string };

// Registered globally (see AppModule): runs before every handler.
// Checks only the token's signature and expiry, never the database.
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const [scheme, token] = req.headers.authorization?.split(" ") ?? [];
    const userId = scheme === "Bearer" && token ? await verifyAccessToken(token) : null;

    // One error for missing, malformed and expired tokens: the client's response is the same
    // (refresh once, else log in again).
    if (!userId) {
      throw new UnauthorizedException({ error: "unauthorized", message: "Please log in" } satisfies ApiError);
    }
    req.userId = userId;
    return true;
  }
}
