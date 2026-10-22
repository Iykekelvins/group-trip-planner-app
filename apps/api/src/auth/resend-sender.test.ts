import { describe, expect, it } from "vitest";
import { loginCodeEmail } from "./login-code-email.js";
import { EmailSendError, ResendSender } from "./resend-sender.js";

// Unit tests: a fake fetch records the request and returns a canned response. No network.
function fakeFetch(response: Response | Error) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = ((url: string, init: RequestInit) => {
    calls.push({ url, init });
    return response instanceof Error ? Promise.reject(response) : Promise.resolve(response);
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const from = "Group Trips <login@trips.example.com>";
const email = loginCodeEmail("bola@example.com", "042917", 10);

describe("ResendSender", () => {
  it("posts the email to Resend with the key and sender", async () => {
    const { fn, calls } = fakeFetch(new Response(JSON.stringify({ id: "49a3999c" }), { status: 200 }));
    await new ResendSender("re_test", from, fn).send(email);

    const [call] = calls;
    expect(call!.url).toBe("https://api.resend.com/emails");
    expect(call!.init.method).toBe("POST");
    expect(call!.init.headers).toMatchObject({ Authorization: "Bearer re_test" });
    const body = JSON.parse(call!.init.body as string) as Record<string, string>;
    expect(Object.keys(body).sort()).toEqual(["from", "html", "subject", "text", "to"]);
    expect(body).toMatchObject({ from, to: "bola@example.com", subject: "042917 is your Group Trips code" });
    expect(body.text).toContain("Your Group Trips login code is 042917.");
    expect(body.html).toContain("042917");
  });

  it("turns refusals, outages and odd answers into EmailSendError", async () => {
    const attempt = (response: Response | Error) => new ResendSender("re_test", from, fakeFetch(response).fn).send(email);

    const refused = attempt(new Response(JSON.stringify({ name: "validation_error", message: "Domain not verified" }), { status: 403 }));
    await expect(refused).rejects.toThrow(EmailSendError);
    await expect(refused).rejects.toThrow("Resend 403: ");
    await expect(attempt(new TypeError("fetch failed"))).rejects.toThrow(EmailSendError);
    await expect(attempt(new Response("<html>", { status: 200 }))).rejects.toThrow(EmailSendError);
  });
});

describe("loginCodeEmail", () => {
  it("puts the code in the subject, and says how long it lasts", () => {
    expect(email.subject).toBe("042917 is your Group Trips code");
    expect(email.text).toContain("It works for 10 minutes, once.");
    expect(email.html).toContain("It works for 10 minutes, once.");
  });
});
