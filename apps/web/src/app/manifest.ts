import type { MetadataRoute } from "next";
import { DESCRIPTION, SITE_NAME, TAGLINE } from "@/lib/site";

// Makes Group Trips installable ("Add to Home screen"). Served at /manifest.webmanifest and linked
// from every page automatically. The PNG icons in public/icons are rendered from app/icon.svg's mark.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: `${SITE_NAME}: ${TAGLINE}`,
    short_name: SITE_NAME,
    description: DESCRIPTION,
    // Opens into the app, not the landing page: /groups sends a logged-out user to /login.
    start_url: "/groups",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#faf7f2", // --ground (light): the splash screen while it starts
    theme_color: "#0b5f6e", // --primary
    categories: ["travel", "finance", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
