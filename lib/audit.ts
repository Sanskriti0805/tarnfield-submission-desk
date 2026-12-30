import { createHash } from "node:crypto";
import { db, ensureSchema } from "./db";
import type { User } from "./users";

// The record regulators and internal audit ask for. Append only: nothing here is ever updated or
// deleted. Each entry carries the hash of the one before it, so an edited or removed entry breaks
// the chain and verifyChain() reports it.
export type AuditEvent = {
  seq: number;
  submission_id: string;
  at: string;
  actor: string;
  actor_role: string;
  type: string;
  detail: Record<string, unknown>;
  prev_hash: string;
  hash: string;
};

export const AGENT_ACTOR = { name: "Agent", role: "agent" };

function digest(prev: string, e: { submission_id: string; at: string; actor: string; actor_role: string; type: string; detail: string }) {
  return createHash("sha256")
    .update([prev, e.submission_id, e.at, e.actor, e.actor_role, e.type, e.detail].join("\n"))
    .digest("hex");
}

export async function record(
  submissionId: string,
  actor: Pick<User, "name" | "role"> | { name: string; role: string },
  type: string,
  detail: Record<string, unknown>,
) {
  await ensureSchema();
  const last = await db().execute({
    sql: "SELECT hash FROM events WHERE submission_id = ? ORDER BY seq DESC LIMIT 1",
    args: [submissionId],
  });
  const prev = (last.rows[0]?.hash as string) ?? "start";
  const at = new Date().toISOString();
  const d = JSON.stringify(detail);
  const e = { submission_id: submissionId, at, actor: actor.name, actor_role: actor.role, type, detail: d };
  await db().execute({
    sql: "INSERT INTO events (submission_id, at, actor, actor_role, type, detail, prev_hash, hash) VALUES (?,?,?,?,?,?,?,?)",
    args: [submissionId, at, actor.name, actor.role, type, d, prev, digest(prev, e)],
  });
}

export async function eventsFor(submissionId: string): Promise<AuditEvent[]> {
  await ensureSchema();
  const r = await db().execute({ sql: "SELECT * FROM events WHERE submission_id = ? ORDER BY seq ASC", args: [submissionId] });
  return r.rows.map((x) => ({
    seq: Number(x.seq),
    submission_id: String(x.submission_id),
    at: String(x.at),
    actor: String(x.actor),
    actor_role: String(x.actor_role),
    type: String(x.type),
    detail: JSON.parse(String(x.detail)),
    prev_hash: String(x.prev_hash),
    hash: String(x.hash),
  }));
}

export function verifyChain(events: AuditEvent[]): { ok: boolean; brokenAt: number | null } {
  let prev = "start";
  for (const e of events) {
    const want = digest(prev, { ...e, detail: JSON.stringify(e.detail) });
    if (e.prev_hash !== prev || e.hash !== want) return { ok: false, brokenAt: e.seq };
    prev = e.hash;
  }
  return { ok: true, brokenAt: null };
}
