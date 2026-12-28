import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";

function endpoint(url: string) {
  return new URL(url).hostname.replace("-pooler.", ".");
}

export default async function setup() {
  const { TEST_DATABASE_URL, DATABASE_URL } = process.env;
  if (!TEST_DATABASE_URL) {
    console.warn("Skipping API integration tests because TEST_DATABASE_URL is unset.");
    return;
  }
  if (DATABASE_URL && endpoint(DATABASE_URL) === endpoint(TEST_DATABASE_URL)) {
    throw new Error("Use an isolated TEST_DATABASE_URL on a separate Neon branch.");
  }
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  try {
    await migrate(drizzle(pool), { migrationsFolder: "drizzle" });
  } finally {
    await pool.end();
  }
}
