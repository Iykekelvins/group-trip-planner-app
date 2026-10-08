import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

// A small pool over Neon's pooled endpoint. Connections open lazily on the first query,
// so booting the API (or a health check) doesn't wake the database.
export function createDb(databaseUrl: string) {
  const pool = new Pool({
    connectionString: databaseUrl,
    max: 5,
    // pg waits forever by default. A connection silently dropped by the network would then hang a
    // request (and anything waiting on its locks) indefinitely; these turn that into an error.
    // Generous enough for a sleeping Neon database to wake up (a few seconds).
    connectionTimeoutMillis: 10_000,
    query_timeout: 20_000,
    // TCP keep-alive probes stop routers and NATs from quietly dropping idle connections.
    keepAlive: true,
  });
  return drizzle({ client: pool, schema });
}

export type Db = ReturnType<typeof createDb>;
// The handle inside db.transaction(async (tx) => ...), for helpers that must join a transaction.
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
