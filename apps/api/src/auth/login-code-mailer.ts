import { Injectable, Logger } from "@nestjs/common";
import { env } from "../env.js";

// Delivers login codes. A class of its own so tests can swap it out and read the code.
// Demo mode (EMAIL_MODE=demo, the only mode until an email service is added): nothing is sent; the
// API hands the code back to the app, which shows it on screen.
@Injectable()
export class LoginCodeMailer {
  private readonly logger = new Logger(LoginCodeMailer.name);

  /** Demo mode: the code is returned to the app and shown on screen instead of being emailed. */
  readonly showsCode = env.EMAIL_MODE === "demo";

  sendLoginCode(email: string, code: string): Promise<void> {
    // Handy while developing. Never in production: hosting logs are kept, and a code in them is a
    // way into someone's account.
    if (env.NODE_ENV !== "production") this.logger.log(`Login code for ${email}: ${code}`);
    return Promise.resolve();
  }
}
