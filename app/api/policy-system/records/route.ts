import { connection } from "next/server";
import { db, ensureSchema, j } from "@/lib/db";
// Stand-in for the client's policy system API (Dana confirmed it can create and read records).
export async function GET() {
  await connection();
  await ensureSchema();
  const r = await db().execute("SELECT * FROM policy_records ORDER BY created_at DESC");
  return Response.json(r.rows.map((x) => ({ id: x.id, submission_id: x.submission_id, created_at: x.created_at, created_by: x.created_by, payload: j(x.payload, {}) })));
}
