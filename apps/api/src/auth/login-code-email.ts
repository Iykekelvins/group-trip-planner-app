import type { Email } from "./resend-sender.js";

// The login code email. The code goes in the subject too, so it shows in the phone's notification
// and people can log in without opening their inbox.
export function loginCodeEmail(to: string, code: string, validMinutes: number): Email {
  const subject = `${code} is your Group Trips code`;
  const text = [
    `Your Group Trips login code is ${code}.`,
    `It works for ${validMinutes} minutes, once.`,
    "If you didn't ask for it, ignore this email: nobody can log in without the code.",
  ].join("\n\n");
  // Inline styles only: most email apps drop <style> blocks. The code is 6 digits, so nothing to escape.
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f4ef;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1f1d1a">
  <div style="max-width:420px;margin:0 auto;background:#ffffff;border-radius:16px;padding:28px">
    <p style="margin:0 0 4px;font-weight:700;font-size:18px">Group Trips</p>
    <p style="margin:0 0 20px;color:#5f5a52">Your login code:</p>
    <p style="margin:0 0 20px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:6px">${code}</p>
    <p style="margin:0 0 8px;color:#5f5a52;font-size:14px">It works for ${validMinutes} minutes, once.</p>
    <p style="margin:0;color:#5f5a52;font-size:14px">If you didn't ask for it, ignore this email: nobody can log in without the code.</p>
  </div>
</body></html>`;
  return { to, subject, text, html };
}
