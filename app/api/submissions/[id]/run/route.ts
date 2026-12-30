import { getDocs, getSubmission, save } from "@/lib/store";
import { runAppetite, runBrief, runGaps, runReader } from "@/lib/agents";
import { llmReady } from "@/lib/llm";
import { currentUser } from "@/lib/session";
import { record } from "@/lib/audit";
export const maxDuration = 120;

// Runs one agent. The screen calls the four steps in order, so each is its own short request.
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { step } = await req.json();
  const s = await getSubmission(id);
  if (!s) return Response.json({ error: "Not found" }, { status: 404 });
  if (s.status === "decided") return Response.json({ error: "This file is decided. Its record cannot change." }, { status: 409 });
  if (!llmReady()) return Response.json({ error: "The agents are not configured: no model key is set on this server." }, { status: 503 });
  const user = await currentUser();
  if (user.role === "compliance") return Response.json({ error: "Compliance has read-only access." }, { status: 403 });
  try {
    const docs = await getDocs(id);
    if (step === "read") {
      await record(id, user, "agents_started_by_person", { started_by: user.name });
      await runReader(s, docs);
    } else if (step === "gaps") await runGaps(s, docs);
    else if (step === "appetite") await runAppetite(s);
    else if (step === "brief") await runBrief(s);
    else return Response.json({ error: "Unknown step" }, { status: 400 });
    await save(s);
    return Response.json({ ok: true });
  } catch (e) {
    const msg = String((e as Error).message ?? e).slice(0, 400);
    await record(id, { name: "Agent", role: "agent" }, "agent_failed", { step, error: msg });
    return Response.json({ error: `The ${step} agent failed: ${msg}` }, { status: 500 });
  }
}
