// Runs every SQL file in db/migrations that hasn't run yet, in name order.
// Each file runs inside a transaction: it either fully applies or not at all.
//
//   npm run migrate
//
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";

// The Pool talks over WebSockets; this makes it work on every Node version.
neonConfig.webSocketConstructor = ws;

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.join(here, "..", "db", "migrations");

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is not set. Add it to api/.env first.");
  process.exit(1);
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const client = await pool.connect();

try {
  await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name       text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )`);

  const { rows } = await client.query("SELECT name FROM schema_migrations");
  const done = new Set(rows.map((r) => r.name));
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();

  let ran = 0;
  for (const file of files) {
    if (done.has(file)) continue;
    const text = await readFile(path.join(dir, file), "utf8");
    process.stdout.write(`→ ${file} ... `);
    try {
      await client.query("BEGIN");
      await client.query(text);
      await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
      await client.query("COMMIT");
      console.log("done");
      ran++;
    } catch (err) {
      await client.query("ROLLBACK");
      console.log("failed");
      throw err;
    }
  }
  console.log(ran ? `Applied ${ran} migration(s).` : "Database is up to date.");
} catch (err) {
  console.error("Migration stopped:", err.message);
  process.exitCode = 1;
} finally {
  client.release();
  await pool.end();
}
