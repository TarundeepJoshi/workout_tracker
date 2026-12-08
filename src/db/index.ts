import { Pool } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { PGlite } from "@electric-sql/pglite";
import * as schema from "./schema";
import path from "path";

export type AppDatabase = ReturnType<typeof drizzlePglite<typeof schema>>;

const globalForDb = globalThis as unknown as {
  __db?: AppDatabase;
  __pglite?: PGlite;
  __dbMode?: "neon" | "pglite";
  __bootstrapPromise?: Promise<void>;
};

export function getDbMode(): "neon" | "pglite" {
  return process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0
    ? "neon"
    : "pglite";
}

export function getDb(): AppDatabase {
  if (globalForDb.__db) {
    return globalForDb.__db;
  }

  const databaseUrl = process.env.DATABASE_URL?.trim();

  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    const db = drizzleNeon(pool, { schema }) as unknown as AppDatabase;
    globalForDb.__db = db;
    globalForDb.__dbMode = "neon";
    return db;
  }

  // Local PostgreSQL via PGlite (persisted in .pglite-data)
  const dataDir = path.join(process.cwd(), ".pglite-data");
  const client = globalForDb.__pglite ?? new PGlite(dataDir);
  globalForDb.__pglite = client;
  const db = drizzlePglite(client, { schema });
  globalForDb.__db = db;
  globalForDb.__dbMode = "pglite";
  return db;
}

export async function runRawSql(statement: string): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (databaseUrl) {
    const pool = new Pool({ connectionString: databaseUrl });
    await pool.query(statement);
    await pool.end();
    return;
  }
  getDb();
  if (globalForDb.__pglite) {
    await globalForDb.__pglite.exec(statement);
  }
}

export { schema };
