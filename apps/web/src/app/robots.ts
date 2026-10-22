import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Public pages may be crawled; the app itself is behind a login (crawlers would only be redirected
// to /login), invites carry private tokens, and /wake and /waking are plumbing.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/groups", "/invite", "/wake", "/waking"] },
    sitemap: new URL("/sitemap.xml", SITE_URL).href,
  };
}
