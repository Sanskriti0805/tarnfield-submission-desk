import { createClient, type Client } from "@libsql/client";

// One SQLite-compatible database. Locally it is a file; when deployed it is a hosted libSQL
// database (TURSO_DATABASE_URL + TURSO_AUTH_TOKEN). Same SQL in both places.
let client: Client | null = null;
let ready: Promise<void> | null = null;

export function db(): Client {
  if (!client) {
    client = createClient({
      url: process.env.TURSO_DATABASE_URL || "file:local.db",
      authToken: process.env.TURSO_AUTH_TOKEN,
    });
  }
  return client;
}

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY, received_at TEXT NOT NULL, broker TEXT NOT NULL, broker_email TEXT NOT NULL,
    subject TEXT NOT NULL, cover_note TEXT NOT NULL, status TEXT NOT NULL,
    insured TEXT, facts TEXT, checks TEXT, agents TEXT, decision TEXT, policy_record_id TEXT)`,
  `CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY, submission_id TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL,
    b64 TEXT NOT NULL, lines TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS events (
    seq INTEGER PRIMARY KEY AUTOINCREMENT, submission_id TEXT NOT NULL, at TEXT NOT NULL,
    actor TEXT NOT NULL, actor_role TEXT NOT NULL, type TEXT NOT NULL, detail TEXT NOT NULL,
    prev_hash TEXT NOT NULL, hash TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS policy_records (
    id TEXT PRIMARY KEY, submission_id TEXT NOT NULL, created_at TEXT NOT NULL, created_by TEXT NOT NULL,
    payload TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS outbox (
    id INTEGER PRIMARY KEY AUTOINCREMENT, submission_id TEXT NOT NULL, at TEXT NOT NULL, to_addr TEXT NOT NULL,
    subject TEXT NOT NULL, body TEXT NOT NULL, sent_by TEXT NOT NULL)`,
];

export async function ensureSchema(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      for (const s of SCHEMA) await db().execute(s);
    })();
  }
  return ready;
}

export function j<T>(v: unknown, fallback: T): T {
  if (typeof v !== "string" || !v) return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}
