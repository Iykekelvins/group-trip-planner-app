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
| `EMAIL_FROM` | `Group Trips <login@trips.<your domain>>` |
| `BACHS_SECRET_KEY`, `BACHS_BASE_URL` | sandbox key and `https://sandbox-api.bachs.io` while testing; live ones for real money |
| `BACHS_WEBHOOK_SECRET` | step 6 (put anything 1+ characters for now, then replace it) |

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

In Bachs' dashboard, add a webhook endpoint `https://<service>.onrender.com/webhooks/bachs`, copy its
signing secret into Render's `BACHS_WEBHOOK_SECRET`, and redeploy the API.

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
