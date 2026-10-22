import { z } from "zod";

export type Email = { to: string; subject: string; text: string; html: string };

// Sending failed: Resend refused it, was down, or didn't answer in time. Nothing was delivered.
export class EmailSendError extends Error {}

const sentResponse = z.object({ id: z.string() });

// Sends email through Resend's HTTP API (POST /emails). Plain fetch, no SDK: one endpoint.
// HTTPS rather than SMTP, because Render's free tier blocks outgoing SMTP ports.
export class ResendSender {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    // Injectable so tests can check the exact request without calling Resend.
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(email: Email): Promise<void> {
    let res: Response;
    try {
      res = await this.fetchFn("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${this.apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: this.from, to: email.to, subject: email.subject, text: email.text, html: email.html }),
        // Someone is waiting on the login screen: fail with a clear message rather than hang.
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new EmailSendError(`Resend unreachable: ${(error as Error).message}`);
    }
    if (!res.ok) {
      // The body names the problem (unverified domain, bad key, rate limit). It never contains the key.
      throw new EmailSendError(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    if (!sentResponse.safeParse(await res.json().catch(() => null)).success) {
      throw new EmailSendError("Resend returned an unexpected response");
    }
  }
}
