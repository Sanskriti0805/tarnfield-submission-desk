import { getFile } from "@/lib/store";
export async function GET(_: Request, { params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const f = await getFile(docId);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(Buffer.from(f.b64, "base64"), { headers: { "content-type": f.mime, "content-disposition": `inline; filename="${f.filename}"` } });
}
