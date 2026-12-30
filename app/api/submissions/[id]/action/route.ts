import { getSubmission } from "@/lib/store";
import { currentUser } from "@/lib/session";
import { confirmFacts, decide, editFact, Refused, resolveValue, sendBrokerEmail } from "@/lib/actions";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const b = await req.json();
  const s = await getSubmission(id);
  if (!s) return Response.json({ error: "Not found" }, { status: 404 });
  const u = await currentUser();
  try {
    if (b.type === "edit_fact") await editFact(s, u, String(b.key), String(b.value ?? ""), String(b.reason ?? ""));
    else if (b.type === "resolve_value") await resolveValue(s, u, Number(b.value), String(b.reason ?? ""));
    else if (b.type === "send_email") await sendBrokerEmail(s, u, String(b.subject ?? ""), String(b.body ?? ""));
    else if (b.type === "confirm_facts") await confirmFacts(s, u);
    else if (b.type === "decide") await decide(s, u, b.action, String(b.reason ?? ""));
    else return Response.json({ error: "Unknown action" }, { status: 400 });
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof Refused) return Response.json({ error: e.message }, { status: 403 });
    throw e;
  }
}
