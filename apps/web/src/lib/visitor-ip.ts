import "server-only";
import { headers } from "next/headers";

// The IP of the browser making this request, to pass on to the API's rate limits. On Vercel these
// headers are set by Vercel itself: it overwrites whatever the browser sends, so they can't be
// faked. Locally they're whatever `next dev`/`next start` saw, which is fine for development.
export async function visitorIp(): Promise<string | undefined> {
  const h = await headers();
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;
}
