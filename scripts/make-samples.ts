// Builds the broker files (real PDFs, spreadsheets and CSVs) for the sample submissions and
// writes them, base64 encoded, to samples/seed.json. The app parses them at intake like any upload.
import PDFDocument from "pdfkit";
import * as XLSX from "xlsx";
import { writeFileSync, mkdirSync } from "node:fs";
import { SAMPLES, type Sample } from "../samples/data";

const money = (n: number) => "$" + n.toLocaleString("en-US");

function pdf(lines: (string | { h: string })[]): Promise<Buffer> {
  return new Promise((resolve) => {
    const doc = new PDFDocument({ margin: 54, size: "LETTER" });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    for (const l of lines) {
      if (typeof l === "string") doc.font("Helvetica").fontSize(10.5).text(l, { lineGap: 3 });
      else doc.moveDown(0.6).font("Helvetica-Bold").fontSize(12.5).text(l.h, { lineGap: 4 });
    }
    doc.end();
  });
}

async function application(s: Sample) {
  return pdf([
    { h: "COMMERCIAL INSURANCE APPLICATION" },
    `Submitted by: ${s.broker} (${s.brokerContact})`,
    { h: "Applicant" },
    `Named insured: ${s.insured}`,
    `Nature of business: ${s.business}`,
    `Description of operations: ${s.operations}`,
    `Annual revenue: ${s.revenue}`,
    `Number of employees: ${s.employees}`,
    { h: "Coverage requested" },
    `Coverage: ${s.coverages}`,
    `Proposed effective date: ${s.effective}`,
    `Current carrier: ${s.priorCarrier}`,
    `Number of locations: ${s.locs.length}`,
    s.statedTiv ? `Total insured value (all locations): ${money(s.statedTiv)}` : "Total insured value (all locations): see schedule",
    { h: "Declarations" },
    "The applicant declares that the statements in this application are true to the best of their knowledge.",
    `Signed on behalf of ${s.insured}`,
  ]);
}

function schedule(s: Sample): { name: string; mime: string; bytes: Buffer } {
  const head = ["Loc", "Address", "City", "State", "Building value", "Contents value", "Business income", "Total value", "Year built", "Construction", "Sprinklered"];
  const rows = s.locs.map((l, i) => [i + 1, l.address, l.city, l.state, money(l.building), money(l.contents), money(l.bi), money(l.building + l.contents + l.bi), l.year, l.construction, l.sprinklered]);
  const total = s.locs.reduce((a, l) => a + l.building + l.contents + l.bi, 0);
  const aoa = [[`Schedule of locations and values: ${s.insured}`], head, ...rows, ["", "", "", "", "", "", "Schedule total", money(total), "", "", ""]];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  if (s.scheduleFormat === "csv") return { name: "schedule-of-values.csv", mime: "text/csv", bytes: Buffer.from(XLSX.utils.sheet_to_csv(ws)) };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Locations");
  return { name: "schedule-of-values.xlsx", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes: XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer };
}

async function lossRun(s: Sample) {
  const c = s.claims!;
  return pdf([
    { h: "FIVE-YEAR LOSS RUN" },
    `Insured: ${s.insured}`,
    `Issued by: ${s.priorCarrier.replace(" (non-renewing)", "")}`,
    "Period covered: January 1, 2022 to December 31, 2026",
    { h: "Claims" },
    ...(c.length === 0
      ? ["No claims reported in the period."]
      : c.map((x, i) => `Claim ${i + 1}: date of loss ${x.date}; type ${x.type}; total incurred ${money(x.amount)}; status ${x.status}.${x.note ? " " + x.note : ""}`)),
    `Total number of claims: ${c.length}`,
    `Total incurred: ${money(c.reduce((a, x) => a + x.amount, 0))}`,
  ]);
}

async function main() {
  const out = [];
  for (const s of SAMPLES) {
    const files = [{ name: "application.pdf", mime: "application/pdf", bytes: await application(s) }, schedule(s)];
    if (s.claims) files.push({ name: "loss-run.pdf", mime: "application/pdf", bytes: await lossRun(s) });
    files.push({ name: "covering-note.txt", mime: "text/plain", bytes: Buffer.from(`From: ${s.brokerContact} <${s.brokerEmail}>\nSubject: ${s.subject}\n\n${s.note}`) });
    out.push({
      id: s.id, hoursAgo: s.hoursAgo, broker: s.broker, broker_email: s.brokerEmail, subject: s.subject, cover_note: s.note,
      files: files.map((f) => ({ filename: f.name, mime: f.mime, b64: f.bytes.toString("base64") })),
    });
  }
  mkdirSync("samples", { recursive: true });
  writeFileSync("samples/seed.json", JSON.stringify(out));
  console.log("wrote samples/seed.json:", out.map((o) => `${o.id} (${o.files.length} files)`).join(", "));
}
main();
