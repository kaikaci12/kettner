import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";

export type Database = NeonDatabase;

export async function withDatabase<T>(run: (db: Database) => Promise<T>): Promise<T> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Missing DATABASE_URL");
  const pool = new Pool({ connectionString, max: 1 });
  try {
    return await run(drizzle(pool));
  } finally {
    await pool.end();
  }
}
