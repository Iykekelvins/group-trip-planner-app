import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema.js";

// A small pool over Neon's pooled endpoint. Connections open lazily on the first query,
// so booting the API (or a health check) doesn't wake the database.
export function createDb(databaseUrl: string) {
  return drizzle({ client: new Pool({ connectionString: databaseUrl, max: 5 }), schema });
}

export type Db = ReturnType<typeof createDb>;
// The handle inside db.transaction(async (tx) => ...), for helpers that must join a transaction.
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
