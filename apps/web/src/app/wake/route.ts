import { connection } from "next/server";
import { api } from "@/lib/api";

// The browser calls this to wake the API, which sleeps after 15 quiet minutes on Render's free
// plan and takes about a minute to start. It answers once the API does, so the notice that
// called it knows when to go away. The API's health check never touches the database, so this
// doesn't wake that too.
export async function GET() {
  await connection(); // every call checks the API now: never a cached answer
  const res = await api<{ status: string }>("/health");
  return Response.json({ awake: res.ok }, { status: res.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
