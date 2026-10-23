import { sql } from "drizzle-orm";
import { ledgerEntries } from "../db/schema.js";

// Ledger entries that count toward someone's share: money they paid in, and corrections. Refunds
// don't: money given back (leftovers, an overpayment) is never a reason to owe again. Used
// wherever "how much of their share have they paid?" is asked, so the answer is the same everywhere.
export const towardShare = sql`${ledgerEntries.kind} in ('contribution', 'adjustment')`;
