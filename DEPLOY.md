# Deploying

API on Render (free, `render.yaml`), web on Vercel Hobby (`apps/web/vercel.json`), database on Neon
(free), email through Resend (free). Do the steps in order: each one needs a value from the one
before. Secrets go straight into the dashboards, never into git.

## 1. Two secrets

Generate two different values, one at a time (each is at least 32 random characters):

```
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

- `JWT_SECRET`: the API only.
- `CLIENT_IP_SECRET`: the same value on Render and on Vercel.

## 2. Neon

Use the production branch's **pooled** connection string (the host contains `-pooler`) and change
the end to `sslmode=verify-full`. The API refuses to start with anything weaker.

## 3. Resend

Domains > Add `trips.<your domain>`, add the DNS records it shows where the domain is managed, and
wait for "Verified". Then API Keys > create one with sending access.

## 4. Render (API)

Dashboard > New > Blueprint > this repo. It reads `render.yaml` (Frankfurt, next to Neon) and asks
for each `sync: false` value:

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | step 2 |
| `JWT_SECRET`, `CLIENT_IP_SECRET` | step 1 |
| `WEB_URL` | `https://trips.<your domain>` (the address you'll give Vercel in step 5) |
| `RESEND_API_KEY` | step 3 |
| `EMAIL_FROM` | e.g. `Group Trips <login@trips.yourportfolio.com>` (inbox name, then the address in `<>`) |
| `BACHS_SECRET_KEY` | Bachs key (below): `sk_sandbox_…` while testing |
| `BACHS_BASE_URL` | `https://sandbox-api.bachs.io` with a sandbox key; `https://api.bachs.io` with a live one |
| `BACHS_WEBHOOK_SECRET` | step 6 (put anything, e.g. `temp`, for now, then replace it) |

**Getting the Bachs key:** dashboard > developer section (sidebar, or your company name at the
top left) > API keys > **Create secret key**. Name it, and tick only `payments:write`: creating
checkout sessions is the only call the API makes. If a payment is refused with `Bachs 403` in the
API log, the message names the missing scope (possibly `customers:write`, since the payer's email
is sent): add just that one. Try it locally with the sandbox key first. Sandbox keys (`sk_sandbox_`) work right after sign-up. Live
keys (`sk_live_`) come after verifying once (ID + selfie via Smile ID, and a withdrawal bank account
in the same name; usually within 48 hours). Switch the key and `BACHS_BASE_URL` together: never mix
sandbox and live. Bachs allows one active key per environment, so a new key means updating Render.

The first deploy installs, builds, runs the migrations, then starts. A failed migration fails the
deploy and the previous version keeps running. Check `https://<service>.onrender.com/health`
answers `{"status":"ok"}`.

## 5. Vercel (web)

Add New > Project > this repo, **Root Directory `apps/web`** (it picks up `vercel.json`). Env vars:

| Variable | Value |
| --- | --- |
| `API_URL` | `https://<service>.onrender.com` |
| `CLIENT_IP_SECRET` | step 1, same as Render |
| `SITE_URL` | `https://trips.<your domain>` |

Then Settings > Domains > add `trips.<your domain>` and create the CNAME record it shows.

## 6. Bachs webhook

Bachs > Developer Portal (bottom left) > Webhooks > **Add destination**:

- URL: `https://<service>.onrender.com/webhooks/bachs`
- Events: `collection.succeeded`, `collection.underpaid`, `collection.failed`, `checkout.expired`
  (the only ones the API handles; others are ignored).

Save, open the endpoint, copy its signing secret into Render's `BACHS_WEBHOOK_SECRET`, and redeploy
the API. When you switch to live, check whether live mode needs its own destination and secret.

## 7. Check it

- Log in with your own email: the code arrives (check spam the first time).
- After 15 idle minutes, open the site: "Waking up the server" shows, then the page.
- Make a small sandbox payment and see it on the trip's Money tab.

## Notes

- Node 24 everywhere (`.node-version`, `engines`). Not 25: it dropped Corepack, which the build
  commands use as `corepack pnpm` (`corepack enable` fails on Render's read-only `/usr/bin`).
- Leave `TRUST_PROXY_HOPS=0` on Render: visitors' IPs come from the web server instead.
- No keep-awake pinger: it would burn Neon's free compute hours. The health check never touches
  the database, so Render's checks don't wake it.
