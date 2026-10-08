import { Injectable, Logger } from "@nestjs/common";
import { env } from "../env.js";

// Delivers login codes. Development prints them to the console; Resend replaces this before launch.
// A class of its own so tests can swap it out and read the code.
@Injectable()
export class LoginCodeMailer {
  private readonly logger = new Logger(LoginCodeMailer.name);

  sendLoginCode(email: string, code: string): Promise<void> {
    if (env.NODE_ENV === "production") {
      return Promise.reject(new Error("Login code email is not set up yet"));
    }
    this.logger.log(`Login code for ${email}: ${code}`);
    return Promise.resolve();
  }
}
