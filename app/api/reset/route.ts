import { resetDemo } from "@/lib/store";
export const maxDuration = 60;
export async function POST() {
  await resetDemo();
  return Response.json({ ok: true });
}
