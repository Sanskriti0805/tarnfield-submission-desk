import { extractText, getDocumentProxy } from "unpdf";
import * as XLSX from "xlsx";

// Turns a broker's file into numbered lines. Agents may only cite a document by line number,
// and the citation is checked against these exact lines, so this is the ground truth.
export type Line = { n: number; text: string; page?: number; sheet?: string };

export async function toLines(filename: string, mime: string, bytes: Uint8Array): Promise<Line[]> {
  const lower = filename.toLowerCase();
  const out: Line[] = [];
  const push = (text: string, extra: Partial<Line> = {}) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (t) out.push({ n: out.length + 1, text: t, ...extra });
  };

  if (lower.endsWith(".pdf") || mime === "application/pdf") {
    const pdf = await getDocumentProxy(new Uint8Array(bytes));
    const { text } = await extractText(pdf, { mergePages: false });
    (text as string[]).forEach((pageText, i) => {
      for (const l of pageText.split(/\r?\n/)) push(l, { page: i + 1 });
    });
    return out;
  }
  if (lower.endsWith(".xlsx") || lower.endsWith(".xls") || lower.endsWith(".csv")) {
    const wb = XLSX.read(bytes, { type: "array" });
    for (const name of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: false, defval: "" });
      for (const row of rows) {
        const cells = (row as unknown[]).map((c) => String(c ?? "").trim());
        if (cells.some(Boolean)) push(cells.join(" | "), { sheet: name });
      }
    }
    return out;
  }
  // Plain text, for example the covering note in the email body.
  for (const l of new TextDecoder().decode(bytes).split(/\r?\n/)) push(l);
  return out;
}
