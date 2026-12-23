// One place that talks to PostgreSQL (Neon).
//
// `sql` is a tagged template: values you put in ${...} are sent as
// parameters, never pasted into the SQL text, so they can't cause SQL injection.
//
//   const rows = await sql`SELECT id, name FROM projects WHERE owner_id = ${userId}`;
//
import { neon } from "@neondatabase/serverless";

let client = null;

export function hasDatabase() {
  return Boolean(process.env.DATABASE_URL) || client !== null;
}

function getClient() {
  if (!client) {
    if (!hasDatabase()) {
      throw new Error("DATABASE_URL is not set. Copy .env.example to .env and add your Neon connection string.");
    }
    client = neon(process.env.DATABASE_URL);
  }
  return client;
}

export function sql(strings, ...values) {
  return getClient()(strings, ...values);
}

// Tests swap in an in-memory Postgres here, so they run without Neon.
export function setClientForTests(fn) {
  client = fn;
}
