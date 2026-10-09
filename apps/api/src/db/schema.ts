import { sql } from "drizzle-orm";
import {
  BUDGET_CATEGORIES,
  GROUP_ROLES,
  PAYMENT_STATUSES,
  SPLIT_TYPES,
  TRIP_OPTION_KINDS,
  TRIP_STATUSES,
} from "@trip/shared";
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

// Column names are spelled out in snake_case so the SQL in migrations reads like normal Postgres.
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    email: text("email").unique(),
    phone: text("phone").unique(),
    avatarUrl: text("avatar_url"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // Login is by email or phone, so every user needs at least one. The database enforces it,
  // not just the API, so no code path can create a user nobody can log in as.
  (t) => [check("users_email_or_phone", sql`${t.email} is not null or ${t.phone} is not null`)],
);

// One-time login codes. Only a hash is stored; the plain code exists only in the email.
// Not linked to users: a code can be requested before the account exists (first login creates it).
export const loginCodes = pgTable(
  "login_codes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("login_codes_email_idx").on(t.email)],
);

// A log of accepted login-code requests, used only to enforce rate limits (per email and per IP).
// Kept in Postgres, not memory: Render's free tier restarts often, which would reset in-memory counters.
export const loginCodeRequests = pgTable(
  "login_code_requests",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    ip: text("ip").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("login_code_requests_email_idx").on(t.email, t.createdAt),
    index("login_code_requests_ip_idx").on(t.ip, t.createdAt),
  ],
);

// One row per refresh token. Each is used once and replaced by a new one (rotation).
// All tokens from one login share a family_id, so a stolen-and-reused token can cancel the whole login.
export const refreshTokens = pgTable(
  "refresh_tokens",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    familyId: uuid("family_id").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("refresh_tokens_family_idx").on(t.familyId)],
);

export const groupRole = pgEnum("group_role", GROUP_ROLES);

export const groups = pgTable("groups", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  // Kept for history; if the creator's account is deleted the group lives on.
  createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Who belongs to which group, and with what role. The primary key (group, user) makes
// "joined twice" impossible at the database level.
export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: groupRole("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // The primary key index serves "members of a group"; this one serves "my groups".
  (t) => [primaryKey({ columns: [t.groupId, t.userId] }), index("group_members_user_idx").on(t.userId)],
);

// Shareable invite links. Only a hash of the token is stored, like refresh tokens.
export const groupInvites = pgTable(
  "group_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  // At most one un-revoked link per group, enforced by the database (a backstop to the row lock).
  (t) => [uniqueIndex("group_invites_one_active_idx").on(t.groupId).where(sql`${t.revokedAt} is null`)],
);

export const tripStatus = pgEnum("trip_status", TRIP_STATUSES);
export const splitType = pgEnum("split_type", SPLIT_TYPES);

export const trips = pgTable(
  "trips",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    // Whoever posted the idea. "restrict": an organiser's account can't vanish from under a trip
    // that may later hold money.
    organiserId: uuid("organiser_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    description: text("description"),
    status: tripStatus("status").notNull().default("idea"),
    destination: text("destination"),
    roughDates: text("rough_dates"),
    // Calendar dates, not timestamps: "1-5 December" is the same days in every time zone.
    startsOn: date("starts_on", { mode: "string" }),
    endsOn: date("ends_on", { mode: "string" }),
    // Kobo. bigint: Postgres integer tops out around ₦21m in kobo, too small for trip totals.
    estimatedCostPerPerson: bigint("estimated_cost_per_person", { mode: "number" }),
    // How the budget is divided among the people going. Custom amounts live in trip_custom_shares.
    splitType: splitType("split_type").notNull().default("equal"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trips_group_idx").on(t.groupId),
    check("trips_dates_in_order", sql`${t.endsOn} >= ${t.startsOn}`),
    check("trips_cost_not_negative", sql`${t.estimatedCostPerPerson} >= 0`),
  ],
);

export const tripOptionKind = pgEnum("trip_option_kind", TRIP_OPTION_KINDS);

// Candidate destinations and date ranges for a trip.
export const tripOptions = pgTable(
  "trip_options",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    kind: tripOptionKind("kind").notNull(),
    label: text("label"),
    startsOn: date("starts_on", { mode: "string" }),
    endsOn: date("ends_on", { mode: "string" }),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("trip_options_trip_idx").on(t.tripId),
    // Each kind carries exactly its own fields: a destination has a label and no dates,
    // a date range has both dates (in order) and no label.
    check(
      "trip_options_shape",
      sql`(${t.kind} = 'destination' and ${t.label} is not null and ${t.startsOn} is null and ${t.endsOn} is null)
       or (${t.kind} = 'dates' and ${t.label} is null and ${t.startsOn} is not null and ${t.endsOn} >= ${t.startsOn})`,
    ),
  ],
);

// Approval voting: one row per (option, voter). A member may vote for any number of options;
// the primary key makes voting twice for the same option impossible.
export const tripVotes = pgTable(
  "trip_votes",
  {
    optionId: uuid("option_id")
      .notNull()
      .references(() => tripOptions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.optionId, t.userId] })],
);

// Who's going on a confirmed trip. Must be group members (checked when confirming).
export const tripParticipants = pgTable(
  "trip_participants",
  {
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    // "restrict": a participant's account can't vanish while they're on a trip (money comes later).
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tripId, t.userId] }), index("trip_participants_user_idx").on(t.userId)],
);

// The day-by-day plan for a confirmed trip.
export const itineraryItems = pgTable(
  "itinerary_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    // Must fall within the trip's dates: checked in the service, since a check constraint
    // can't look at another table.
    day: date("day", { mode: "string" }).notNull(),
    // Null = all day. A wall-clock time at the destination, so no time zone.
    time: time("time"),
    title: text("title").notNull(),
    location: text("location"),
    notes: text("notes"),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("itinerary_items_trip_day_idx").on(t.tripId, t.day)],
);

export const budgetCategory = pgEnum("budget_category", BUDGET_CATEGORIES);

// A trip's costs, line by line. Their sum is the funding target (calculated, never stored).
export const tripBudgetItems = pgTable(
  "trip_budget_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    category: budgetCategory("category").notNull(),
    label: text("label").notNull(),
    // Kobo.
    amount: bigint("amount", { mode: "number" }).notNull(),
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("trip_budget_items_trip_idx").on(t.tripId), check("trip_budget_items_amount_positive", sql`${t.amount} > 0`)],
);

// Custom split amounts while planning (only used when trips.split_type = 'custom').
// Whether they add up to the budget is checked by the funding plan, not on save:
// the budget may still change after the split is entered.
export const tripCustomShares = pgTable(
  "trip_custom_shares",
  {
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // Kobo.
    amount: bigint("amount", { mode: "number" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.tripId, t.userId] }), check("trip_custom_shares_amount_not_negative", sql`${t.amount} >= 0`)],
);

// Cumulative funding deadlines: "40% by 1 Nov, 100% by 1 Dec". Saved as a whole list.
export const fundingMilestones = pgTable(
  "funding_milestones",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    dueOn: date("due_on", { mode: "string" }).notNull(),
    // Basis points of the share due by this date, cumulative: 4000 = 40%, the last is 10000.
    cumulativeBps: integer("cumulative_bps").notNull(),
  },
  (t) => [
    index("funding_milestones_trip_idx").on(t.tripId),
    check("funding_milestones_bps_range", sql`${t.cumulativeBps} > 0 and ${t.cumulativeBps} <= 10000`),
  ],
);

// Each person's share, FROZEN when funding starts. From then on this is the source of truth for
// what everyone owes; the budget, split and milestones are locked so nothing can drift from it.
export const tripShares = pgTable(
  "trip_shares",
  {
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "cascade" }),
    // "restrict": someone who owes (or has paid toward) a trip can't disappear from under it.
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    // Kobo.
    amount: bigint("amount", { mode: "number" }).notNull(),
    frozenAt: timestamp("frozen_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.tripId, t.userId] }), check("trip_shares_amount_not_negative", sql`${t.amount} >= 0`)],
);

// ---------- Money ----------

export const paymentStatus = pgEnum("payment_status", PAYMENT_STATUSES);

// One ATTEMPT to pay: its status changes as the provider reports back. Money that actually
// arrived is recorded separately, in ledger_entries.
export const payments = pgTable(
  "payments",
  {
    // Also sent to the provider as the checkout reference and the idempotency key.
    id: uuid("id").primaryKey().defaultRandom(),
    // "restrict" on everything: a payment record must never vanish because something it
    // points at was deleted. Deleting a trip (or its group) with payments fails instead.
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "restrict" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: paymentStatus("status").notNull().default("pending"),
    // Kobo. What we asked for, and what actually arrived (bank transfers can differ).
    amountRequested: bigint("amount_requested", { mode: "number" }).notNull(),
    amountPaid: bigint("amount_paid", { mode: "number" }),
    fee: bigint("fee", { mode: "number" }),
    currency: text("currency").notNull().default("NGN"),
    provider: text("provider").notNull(),
    providerCheckoutId: text("provider_checkout_id").unique(),
    providerPaymentId: text("provider_payment_id").unique(),
    checkoutUrl: text("checkout_url"),
    // The Idempotency-Key the app sent when starting this payment. A retry with the same key gets
    // this payment back instead of creating a second one.
    clientKey: text("client_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (t) => [
    index("payments_trip_idx").on(t.tripId),
    uniqueIndex("payments_user_client_key").on(t.userId, t.clientKey),
    check("payments_amount_requested_positive", sql`${t.amountRequested} > 0`),
    check("payments_amount_paid_not_negative", sql`${t.amountPaid} >= 0`),
    check("payments_fee_not_negative", sql`${t.fee} >= 0`),
  ],
);

export const ledgerEntryKind = pgEnum("ledger_entry_kind", [
  "contribution", // money in from a member (+)
  "processing_fee", // the provider's cut of a contribution (-)
  "spend", // money the group owner spent on the trip, e.g. a booking (-)
  "refund", // money returned to a member (-), Phase 12
  "adjustment", // a correction (+/-): mistakes are fixed by new entries, never by edits
]);

// The ledger: money facts, APPEND-ONLY (a trigger refuses UPDATE and DELETE; see migration
// "ledger_append_only"). Every balance in the app is a SUM over these rows, never a stored number.
export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tripId: uuid("trip_id")
      .notNull()
      .references(() => trips.id, { onDelete: "restrict" }),
    // Who it concerns: the member for contributions and refunds; null for trip-level entries (fees).
    userId: uuid("user_id").references(() => users.id, { onDelete: "restrict" }),
    kind: ledgerEntryKind("kind").notNull(),
    // Kobo, signed: + money into the trip's pot, - money out of it.
    amount: bigint("amount", { mode: "number" }).notNull(),
    paymentId: uuid("payment_id").references(() => payments.id, { onDelete: "restrict" }),
    // For spends: what it was for, which milestone it covers (optional), and who recorded it.
    description: text("description"),
    milestoneId: uuid("milestone_id").references(() => fundingMilestones.id, { onDelete: "restrict" }),
    recordedBy: uuid("recorded_by").references(() => users.id, { onDelete: "restrict" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("ledger_entries_trip_idx").on(t.tripId),
    // A payment produces at most one contribution entry and one fee entry, ever: the database's
    // own guard against recording the same payment twice (e.g. a duplicate webhook).
    uniqueIndex("ledger_entries_one_per_payment_kind").on(t.paymentId, t.kind).where(sql`${t.paymentId} is not null`),
    // Each kind moves money in one direction only.
    check(
      "ledger_entries_sign",
      sql`(${t.kind} = 'contribution' and ${t.amount} > 0)
       or (${t.kind} in ('processing_fee', 'spend', 'refund') and ${t.amount} < 0)
       or (${t.kind} = 'adjustment' and ${t.amount} <> 0)`,
    ),
    // Contributions and refunds belong to a member.
    check("ledger_entries_member", sql`${t.kind} not in ('contribution', 'refund') or ${t.userId} is not null`),
    // A spend always says what it was for and who recorded it.
    check("ledger_entries_spend_details", sql`${t.kind} <> 'spend' or (${t.description} is not null and ${t.recordedBy} is not null)`),
  ],
);

// Every webhook delivery we've acted on, by the provider's event id. Recorded in the SAME
// transaction as acting on it: a duplicate delivery hits the unique key and changes nothing, and
// if acting on it fails, the record rolls back too, so the provider's retry gets a clean second try.
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    // What we did with it: "credited", "ignored", "unknown_payment"... for the audit trail.
    outcome: text("outcome").notNull(),
    // The verified payload, kept for reconciliation and debugging.
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("webhook_events_provider_event").on(t.provider, t.eventId)],
);
