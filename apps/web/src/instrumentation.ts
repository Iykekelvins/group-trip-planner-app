// Runs once when the server starts: refuse to boot on bad config rather than fail on first use.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { webEnv } = await import("./lib/env");
    webEnv();
  }
}
