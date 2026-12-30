import { db, ensureSchema, j } from "./db";
import { toLines } from "./ingest";
import { record } from "./audit";
import type { Doc, Submission } from "./types";
import seed from "@/samples/seed.json";

type SeedItem = { id: string; hoursAgo: number; broker: string; broker_email: string; subject: string; cover_note: string; files: { filename: string; mime: string; b64: string }[] };

function row(x: Record<string, unknown>): Submission {
  return {
    id: String(x.id),
    received_at: String(x.received_at),
    broker: String(x.broker),
    broker_email: String(x.broker_email),
    subject: String(x.subject),
    cover_note: String(x.cover_note),
    status: String(x.status) as Submission["status"],
    insured: (x.insured as string) ?? null,
    facts: j(x.facts, []),
    checks: j(x.checks, {}),
    agents: j(x.agents, {}),
    decisions: j(x.decision, []),
    policy_record_id: (x.policy_record_id as string) ?? null,
  };
}

export async function listSubmissions(): Promise<Submission[]> {
  await ensureSeeded();
  const r = await db().execute("SELECT * FROM submissions ORDER BY received_at ASC");
  return r.rows.map((x) => row(x as Record<string, unknown>));
}

export async function getSubmission(id: string): Promise<Submission | null> {
  await ensureSeeded();
  const r = await db().execute({ sql: "SELECT * FROM submissions WHERE id = ?", args: [id] });
  return r.rows[0] ? row(r.rows[0] as Record<string, unknown>) : null;
}

export async function getDocs(id: string): Promise<Doc[]> {
  const r = await db().execute({ sql: "SELECT id, filename, mime, lines FROM documents WHERE submission_id = ? ORDER BY id", args: [id] });
  return r.rows.map((x) => ({ id: String(x.id), filename: String(x.filename), mime: String(x.mime), lines: j(x.lines, []) }));
}

export async function getFile(docId: string) {
  const r = await db().execute({ sql: "SELECT filename, mime, b64 FROM documents WHERE id = ?", args: [docId] });
  return r.rows[0] ? { filename: String(r.rows[0].filename), mime: String(r.rows[0].mime), b64: String(r.rows[0].b64) } : null;
}

export async function save(s: Submission) {
  await db().execute({
    sql: "UPDATE submissions SET status=?, insured=?, facts=?, checks=?, agents=?, decision=?, policy_record_id=? WHERE id=?",
    args: [s.status, s.insured, JSON.stringify(s.facts), JSON.stringify(s.checks), JSON.stringify(s.agents), JSON.stringify(s.decisions), s.policy_record_id, s.id],
  });
}

// Intake: store the broker's files and read each one into numbered lines.
export async function intake(item: { id: string; received_at: string; broker: string; broker_email: string; subject: string; cover_note: string; files: { filename: string; mime: string; b64: string }[] }) {
  await ensureSchema();
  await db().execute({
    sql: "INSERT INTO submissions (id, received_at, broker, broker_email, subject, cover_note, status, facts, checks, agents, decision) VALUES (?,?,?,?,?,?, 'new', '[]', '{}', '{}', '[]')",
    args: [item.id, item.received_at, item.broker, item.broker_email, item.subject, item.cover_note],
  });
  const names: string[] = [];
  let i = 0;
  for (const f of item.files) {
    i++;
    const lines = await toLines(f.filename, f.mime, new Uint8Array(Buffer.from(f.b64, "base64")));
    await db().execute({
      sql: "INSERT INTO documents (id, submission_id, filename, mime, b64, lines) VALUES (?,?,?,?,?,?)",
      args: [`${item.id}-D${i}`, item.id, f.filename, f.mime, f.b64, JSON.stringify(lines)],
    });
    names.push(`${f.filename} (${lines.length} lines read)`);
  }
  await record(item.id, { name: "Shared inbox", role: "system" }, "submission_received", { from: item.broker_email, subject: item.subject, documents: names });
}

let seeding: Promise<void> | null = null;
export async function ensureSeeded() {
  await ensureSchema();
  if (!seeding) {
    seeding = (async () => {
      const c = await db().execute("SELECT COUNT(*) AS n FROM submissions");
      if (Number(c.rows[0].n) > 0) return;
      await seedAll();
    })();
  }
  return seeding;
}

async function seedAll() {
  const now = Date.now();
  for (const s of seed as SeedItem[]) {
    await intake({ ...s, received_at: new Date(now - s.hoursAgo * 3600_000).toISOString() });
  }
  // History already in the client's policy system, so the agents have something real to look up.
  const history = [
    { id: "PS-88410", insured: "Tolland Furniture Company", year: 2024, outcome: "Declined", by: "Grace Lindqvist", note: "Declined: frame construction, partial sprinklers, recent spray booth fire." },
    { id: "PS-90122", insured: "Ridgeway Foods, Inc.", year: 2025, outcome: "Quoted, not bound", by: "Robert Hale", note: "Quoted with $100,000 equipment breakdown deductible. Broker placed elsewhere." },
    { id: "PS-91377", insured: "Harlow Distribution Co.", year: 2025, outcome: "Quoted, not bound", by: "Tom Aldridge", note: "Quoted standard terms. Lost on price." },
  ];
  for (const h of history) {
    await db().execute({
      sql: "INSERT OR IGNORE INTO policy_records (id, submission_id, created_at, created_by, payload) VALUES (?,?,?,?,?)",
      args: [h.id, "history", `${h.year}-06-01T00:00:00.000Z`, h.by, JSON.stringify({ ...h, kind: "prior_submission" })],
    });
  }
}

export async function resetDemo() {
  await ensureSchema();
  for (const t of ["submissions", "documents", "events", "policy_records", "outbox"]) await db().execute(`DELETE FROM ${t}`);
  seeding = null;
  await ensureSeeded();
}
