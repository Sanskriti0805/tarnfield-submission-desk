import { cookies } from "next/headers";
import { getUser, USERS } from "@/lib/users";
import { currentUser } from "@/lib/session";
import { llmReady, MODEL } from "@/lib/llm";

export async function GET() {
  return Response.json({ user: await currentUser(), users: USERS, agentsReady: llmReady(), model: MODEL });
}
export async function POST(req: Request) {
  const { id } = await req.json();
  const u = getUser(id);
  (await cookies()).set("tf_user", u.id, { path: "/", maxAge: 60 * 60 * 24 * 30 });
  return Response.json({ user: u });
}
