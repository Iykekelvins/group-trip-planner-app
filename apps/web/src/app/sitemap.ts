import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// The public pages. Everything else is per user, behind a login.
export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/login", "/privacy"].map((path) => ({ url: new URL(path, SITE_URL).href }));
}
