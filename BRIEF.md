# Project Brief: Group Trips with Shared Funding (working name: TBD)

## Who I am and how I want to work
I'm a fullstack developer with 4+ years of production React/Next.js experience, deepening my backend skills. I've already shipped one fullstack app (a real-time, geo-based marketplace). I'm building this one with you, but **learning is as important as shipping**. Work with me like this:

- **You write the code.** I won't be writing it myself.
- **Explain before you build.** Before each phase or new concept (payments, webhooks, idempotency, ledgers, background jobs, file uploads), explain what it is, why we need it here, how it works, and the alternatives. Then build it.
- **Build in small steps.** One feature or layer at a time, so I can follow what changed and why.
- **Name the trade-offs.** What we gain, what we give up, when we'd switch.
- **Point out the important parts.** After building, briefly highlight the key lines or decisions in the code worth understanding, not a line-by-line walkthrough.
- **Be direct and concise.** Call out over-engineering.

## The problem
My friends and I constantly talk about trips we want to take (travel, sightseeing, getaways), but they never happen. The ideas die in the group chat because nobody commits a date or money.

**The real problem isn't planning, it's commitment.** Trips are expensive and need months of saving, and things like accommodation need deposits by a certain date. Putting money toward a trip is what turns "we should go" into "we're going."

**Focus: trips only.** Casual hangouts don't need this much structure. Trips do: a big total, a deadline, several people, and bookings that depend on the money being there.

**Who has it:** friend groups, families, colleagues planning trips together.
**What they do today:** WhatsApp group chats, someone's notes app, one person chasing everyone for money and fronting booking deposits.
**Why it's painful:** no deadline, no visible commitment, the organiser becomes the debt collector, nobody knows who has paid, and bookings get missed because the money isn't there in time.

## Existing products (research, not competition)
- **Group savings / ajo apps** (AjoMoney, Bankly, FriendsVow): money-first, built around rotating savings.
- **Clink** (abroad): group savings goals for trips with a target date.
- **Splitwise-style apps:** split costs *after* or *during* the trip.

**My angle: trip-first, before the trip.** The trip is the main object, money is the commitment mechanism, and funding is tied to real booking deadlines. After the trip, it becomes a shared memory (photos).

## Users and roles
- **Organiser:** creates the group and trips, invites members, sets the budget and funding schedule, requests money for bookings. The organiser is also a member and pays their own share like everyone else.
- **Member:** joins via invite, votes, contributes, uploads photos.
- v1 has one organiser per trip.

## Trip lifecycle
`idea → voting → confirmed → funding → funded → ongoing → completed`
plus `cancelled` from most states.

The server enforces valid transitions and who can trigger each.

## Use cases

### Groups
- Sign up / log in.
- Create a group (name, photo).
- Invite members with a shareable link (WhatsApp-friendly); links can expire or be revoked.
- See members and the group's trips.
- Leave a group; the organiser can remove members.

### Trips
- Create a trip idea: destination, description, cover image, rough dates, rough cost.
- Voting: members vote on destination options and date options.
- Confirm the trip: lock destination, dates and who's going (not every group member has to go).
- Itinerary: a simple day-by-day plan (places, activities, notes).
- Trip page: destination, dates, itinerary, budget, funding progress, who has paid, what has been handed over and spent.
- Cancel a trip (refund what is still held; see Refunds).

### Budget and funding
- **Budget by category:** transport, accommodation, activities, food, other. The total is the trip's funding target.
- **Split:** equally among those going, or custom per member.
- **Funding milestones:** e.g. "40% by 1 Nov for the accommodation deposit, the rest by 1 Dec." Each member's share is broken into instalments with due dates. This is what ties money to real bookings.
- Members (organiser included) pay any amount at any time; payments count toward their next due milestone.
- Everyone sees each member's progress; the group sees total progress against each milestone.
- Reminders before each milestone date for members who are behind.
- **Handing over funds:** the organiser requests money for a specific booking against a milestone ("Hotel deposit, Airbnb"). The app owner withdraws it from the Bachs account and sends it to the organiser's bank by hand, then records the handover in the app so everyone sees it.

### Refunds
- Handed-over money is recorded as **spent on bookings**, not owed back. It has usually been paid to a hotel or airline.
- On cancellation, the app refunds what it **still holds** for the trip, pro rata to what each member paid.
- The trip page shows handed-over amounts honestly ("₦240,000 spent on hotel deposit").
- Later: the organiser returns booking refunds through the app and we pass them on to members.
- Never refund or hand over more for a trip than the ledger says we hold for that trip. The pooled Bachs balance won't stop us; our ledger must.

### Memories
- After the trip, members upload photos to the trip's album.
- The completed trip becomes a memory card in the group's history.

## Payments: one Bachs account, manual handover
- **Model:** a friends-only app for groups that trust each other. Every member (organiser included) pays into **one Bachs account in the app owner's name** through hosted checkout. When the organiser needs money for a booking, the app owner withdraws it to their own bank and sends it to the organiser by hand, then records the handover in the app.
- **Why:** no Bachs Connect, so no registered business, no organiser onboarding, no connected accounts. A personal Bachs account goes live with ID verification and a bank account in the owner's name.
- **Transparency is the safeguard:** everyone sees what each member has paid, what has been handed over, and what it was for.
- **What it costs:**
  - The app owner personally moves everyone's money; handovers are manual. Fine for friends, doesn't scale to strangers.
  - All groups' money is one pooled balance; our ledger is the only record of whose money is whose.
  - Refunds and lost disputes debit the owner's balance.
  - Processing fees land on the owner by default; decide whether members cover them.
  - If this ever opens to strangers, revisit Connect (needs a registered business).
- **Webhooks are the source of truth.** Never mark a contribution as paid from a redirect or client event; use `collection.succeeded` / `checkout.completed`. Every payment event reaches the server (that's how the ledger knows who paid for which trip); people get summaries, not a ping per payment.
- **Idempotency keys** (`Idempotency-Key`) on all POST requests to Bachs, and idempotent webhook handling on our side (the same event may arrive twice).
- **Money format:** Bachs uses decimal strings with an ISO currency. Teach me how to store money internally (integer minor units vs numeric) and convert safely at the boundary.
- **Abstraction:** wrap Bachs behind our own `PaymentProvider` interface. Paystack would be the fallback (amounts in kobo).
- **Sandbox first:** take one sandbox payment end to end before writing app code.

## MVP scope (v1)
**In:**
- Auth (email magic link or phone OTP, mocked in development), JWT access/refresh.
- Groups, invite links, membership roles.
- Trips with the full lifecycle, destination/date voting, who's going.
- Simple day-by-day itinerary.
- Budget by category, equal/custom split, funding milestones.
- Contributions via Bachs into the app owner's account, webhook-driven ledger.
- Recording manual handovers to the organiser against milestones.
- Milestone reminders (email).
- Photo uploads for trip covers and albums.
- Responsive web app / PWA.

**Out (for now):**
- In-app chat (the WhatsApp group stays the chat).
- Booking integrations (flights, hotels).
- Refunds UI beyond trip cancellation; returning booking refunds through the app.
- Multiple organisers per trip.
- Native mobile apps.
- Recurring/automatic contributions.
- Expense tracking and settle-up during the trip.
- Multi-currency trips.

## Tech stack (and why)
- **Monorepo:** pnpm + Turborepo: `apps/web`, `apps/api`, `packages/shared` (Zod schemas and types shared across both).
- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS.
- **Backend:** NestJS (modules, guards, interceptors fit a multi-role API with payments).
- **Database:** Neon Postgres + Drizzle ORM.
- **Validation:** Zod.
- **Payments:** Bachs (checkout sessions, refunds, webhooks).
- **Background jobs:** a Postgres-backed queue (e.g. pg-boss) for reminders, milestone checks and webhook processing, so no Redis is needed in v1. Explain why jobs shouldn't run in request handlers or with in-memory timers.
- **File storage:** S3-compatible object storage (e.g. Cloudflare R2) with **presigned uploads**: the browser uploads directly and the API never streams files. Explain why.
- **Email:** a transactional email provider (e.g. Resend) for invites and reminders.
- **Testing:** Vitest, especially for the trip state machine, share/milestone calculations, handovers/refunds and webhook handling.

## Core concepts to teach me as we go
- **Webhooks:** signature verification, retries, out-of-order and duplicate delivery, replay.
- **Idempotency:** on outgoing API calls and incoming webhooks.
- **Ledger thinking:** contributions, handovers and refunds as append-only records; balances and milestone progress derived, not overwritten. Why "the balance must never be wrong" changes how you design tables, especially with one pooled provider balance.
- **Money handling:** precision, rounding when splitting (₦250,000 / 3) and across milestones and pro-rata refunds, where leftover kobo go.
- **Handing over funds:** who can request a handover, against which milestone, and why the ledger must cap it per trip.
- **State machines:** trip lifecycle, enforced server-side.
- **Authorization:** group membership checks on every request (a member of group A can never see group B's trips).
- **Invite links:** secure tokens, expiry, revocation.
- **Background jobs:** scheduling, retries, making jobs safe to run twice.
- **Presigned uploads:** how they work and their security implications.

## Initial data model (to refine together)
- `users`: id, name, email/phone, avatar_url, created_at
- `groups`: id, name, photo_url, created_by, created_at
- `group_members`: group_id, user_id, role (admin | member), joined_at
- `group_invites`: id, group_id, token, created_by, expires_at, revoked_at
- `trips`: id, group_id, organiser_id, title, destination, description, cover_url, status, starts_at, ends_at, created_at
- `trip_participants`: trip_id, user_id (who's going)
- `trip_options` / `trip_votes`: destination and date options, members' votes
- `itinerary_items`: id, trip_id, day, time, title, location, notes
- `budget_items`: id, trip_id, category, label, amount
- `funding_milestones`: id, trip_id, label, percentage or amount, due_date
- `member_shares`: trip_id, user_id, amount_due, split_type (equal | custom)
- `contributions`: id, trip_id, user_id, amount, currency, provider, provider_payment_id, status, created_at
- `fund_handovers`: id, trip_id, milestone_id, amount, purpose, requested_by, recorded_by, bank_reference, created_at
- `refunds`: id, trip_id, user_id, contribution_id, amount, provider_refund_id, status, created_at
- `webhook_events`: id, provider, event_id (unique), type, payload, processed_at
- `trip_photos`: id, trip_id, uploaded_by, url, created_at

Challenge this model where it's wrong. In particular, decide with me whether per-member instalments should be stored or derived from shares and milestones.

## Build phases
1. **Payments sandbox spike:** one hosted checkout in sandbox, end to end: create, pay, confirm, check the balance.
2. **Foundations:** monorepo, shared Zod package, NestJS + Drizzle + Neon, config.
3. **Auth:** login, JWT, guards.
4. **Groups and invites:** create group, invite links, join, membership guards.
5. **Trips and voting:** CRUD, destination/date voting, participants, lifecycle state machine with tests.
6. **Itinerary:** day-by-day items.
7. **Budget and funding setup:** budget categories, shares, milestones, rounding rules, tests.
8. **Contributions:** checkout sessions, webhook handler with signature verification and idempotency, ledger updates, milestone progress UI.
9. **Handovers:** organiser requests money against a milestone; app owner records the handover; ledger caps it per trip.
10. **Background jobs:** milestone reminders, deadline handling, webhook processing via queue.
11. **Photos:** presigned uploads, album, cover images.
12. **Cancellation and refunds:** cancel a trip, refund held funds pro rata via the API.
13. **Polish and deploy:** empty/error states, PWA, deployment.

Each phase should end with something working end to end that I can demo.

## Constraints to design for
- **Money must be correct.** Every contribution is traceable to a provider payment and a webhook event; every handover to a recorded bank transfer.
- **Never hand over or refund more than a trip holds** according to our ledger.
- **Privacy within groups:** only members see a group's trips, photos and payment status.
- **Mobile-first:** most users will open invite links from WhatsApp on their phones.
- **Weak network:** handle failed or slow checkouts gracefully; never double-charge.

## Scaling plan (later, explain each when relevant)
- **Queue:** move from pg-boss to Redis/BullMQ if job volume grows.
- **Caching:** group and trip reads; invalidation on contribution events.
- **Image pipeline:** thumbnails and resizing; CDN delivery.
- **Notifications:** web push and WhatsApp messages for reminders.
- **Recurring contributions:** automatic weekly/monthly payments toward a trip.
- **More payment rails:** card, transfer, mobile money; Paystack as an alternative adapter.
- **Features:** expense tracking during the trip with settle-up at the end, multiple organisers, multi-currency trips, public trip templates ("Detty December in Lagos", "Obudu weekend"), booking integrations, group trip history and stats.
- **Observability:** logging, error tracking, payment reconciliation reports (our ledger vs Bachs' records).
