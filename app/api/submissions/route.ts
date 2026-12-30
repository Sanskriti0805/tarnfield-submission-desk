import { connection } from "next/server";
import { listSubmissions } from "@/lib/store";

export async function GET() {
  await connection();
  const all = await listSubmissions();
  return Response.json(
    all.map((s) => ({
      id: s.id, received_at: s.received_at, broker: s.broker, subject: s.subject, status: s.status, insured: s.insured,
      route: s.checks.route ?? null, open_items: (s.checks.issues ?? []).length,
      recommendation: s.agents.briefData?.recommendation ?? null,
      value: s.checks.value ?? null, last_decision: s.decisions.at(-1) ?? null, email_sent: Boolean(s.agents.email?.sent),
      facts_confirmed: Boolean(s.checks.facts_confirmed),
    })),
  );
}
