import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { env } from "../env.js";

const sameSecret = (given: string, expected: string) =>
  given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));

/**
 * The visitor's IP, for rate limits. Browsers reach the API through the web server, so the
 * connection's IP is the web server's: it sends the visitor's in X-Client-IP, which counts only
 * with the shared secret alongside and only if it's a real IP. Anything else (a direct caller, a
 * wrong secret) falls back to the connection's IP, as trusted by TRUST_PROXY_HOPS.
 */
export function clientIp(req: Request): string {
  const forwarded = req.header("x-client-ip")?.trim();
  const secret = req.header("x-client-ip-secret");
  if (forwarded && secret && env.CLIENT_IP_SECRET && isIP(forwarded) && sameSecret(secret, env.CLIENT_IP_SECRET)) {
    return forwarded;
  }
  return req.ip ?? "unknown";
}

export const ClientIp = createParamDecorator((_: unknown, ctx: ExecutionContext) => clientIp(ctx.switchToHttp().getRequest<Request>()));
