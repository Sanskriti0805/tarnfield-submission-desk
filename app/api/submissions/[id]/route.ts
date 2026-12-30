import { getDocs, getSubmission } from "@/lib/store";
import { eventsFor, verifyChain } from "@/lib/audit";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const s = await getSubmission(id);
  if (!s) return Response.json({ error: "Not found" }, { status: 404 });
  const events = await eventsFor(id);
  return Response.json({ submission: s, docs: await getDocs(id), events, chain: verifyChain(events) });
}
