import { Injectable, Logger } from "@nestjs/common";
import { env } from "../env.js";
import { loginCodeEmail } from "./login-code-email.js";
import { ResendSender } from "./resend-sender.js";

// Delivers login codes. A class of its own so tests can swap it out and read the code.
// EMAIL_MODE=demo: nothing is sent; the API hands the code back to the app, which shows it on screen.
// EMAIL_MODE=resend: emailed through Resend (env.ts makes sure the key and sender are set).
@Injectable()
export class LoginCodeMailer {
  private readonly logger = new Logger(LoginCodeMailer.name);
  private readonly resend =
    env.EMAIL_MODE === "resend" ? new ResendSender(env.RESEND_API_KEY!, env.EMAIL_FROM!) : null;

  /** Demo mode: the code is returned to the app and shown on screen instead of being emailed. */
  readonly showsCode = env.EMAIL_MODE === "demo";

  /** Throws EmailSendError when the email couldn't be sent. */
  async sendLoginCode(email: string, code: string, validMinutes: number): Promise<void> {
    // Handy while developing. Never in production: hosting logs are kept, and a code in them is a
    // way into someone's account.
    if (env.NODE_ENV !== "production") this.logger.log(`Login code for ${email}: ${code}`);
    await this.resend?.send(loginCodeEmail(email, code, validMinutes));
  }
}
