import { jsonCall, toolAgent } from "./llm";
import { db } from "./db";
import { record, AGENT_ACTOR } from "./audit";
import { ACCEPTED_STATES, CUO_TIV_LIMIT, GUIDE_VERSION, RULES, guideAsText, ruleById } from "./appetite";
import type { AgentRun, Brief, BrokerEmail, Checks, Doc, Fact, Finding, Issue, Route, Submission, ValueCheck } from "./types";

// Four agents, each with one job. None of them can quote, decline or refer: they have no tool
// that does it, and the decision endpoint only accepts a named person.
//
//   1. Reader       reads the broker's files and pulls out the facts, each with the line it came from
//   2. Gap finder   lists what is missing or contradictory and drafts the email to the broker
//   3. Appetite     checks the facts against the appetite guide, looking things up with tools
//   4. Brief writer writes the underwriter's one-page brief and a recommendation
//
// After each agent, plain code checks its work. The checks are the part an underwriter can trust.

const money = (s: string | null | undefined): number | null => {
  if (!s) return null;
  const m = String(s).replace(/[, ]/g, "").match(/\$?(-?\d+(?:\.\d+)?)\s*(m|million|k)?/i);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (/^m/i.test(m[2] ?? "")) n *= 1_000_000;
  if (/^k/i.test(m[2] ?? "")) n *= 1_000;
  return Math.round(n);
};
const norm = (s: string) => s.toLowerCase().replace(/[\s$,.;:"'()|]/g, "");
export const usd = (n: number | null | undefined) => (n == null ? "not stated" : "$" + n.toLocaleString("en-US"));

function docsForPrompt(docs: Doc[]) {
  return docs
    .map((d) => `=== DOCUMENT ${d.id} (${d.filename}) ===\n` + d.lines.map((l) => `[line ${l.n}] ${l.text}`).join("\n"))
    .join("\n\n");
}

// ---------------------------------------------------------------------------------------------
// 1. Reader
// ---------------------------------------------------------------------------------------------
const cited = {
  type: "object",
  properties: {
    value: { type: ["string", "null"], description: "The value exactly as the document states it, or null if no document states it." },
    doc: { type: ["string", "null"], description: "Document id the value came from, for example TCI-2701-D1." },
    line: { type: ["integer", "null"], description: "Line number in that document." },
    quote: { type: ["string", "null"], description: "The exact words copied from that line that state the value." },
  },
  required: ["value", "doc", "line", "quote"],
};
const READER_SCHEMA = {
  type: "object",
  properties: {
    insured_name: cited, business: cited, operations: cited, annual_revenue: cited, employees: cited,
    effective_date: cited, coverages: cited, prior_carrier: cited, stated_total_insured_value: cited,
    locations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          address: cited, city: cited, state: cited, building_value: cited, contents_value: cited,
          business_income_value: cited, year_built: cited, construction: cited, sprinklered: cited,
        },
        required: ["address", "city", "state", "building_value", "contents_value", "business_income_value", "year_built", "construction", "sprinklered"],
      },
    },
    claims_history_provided: { type: "boolean", description: "True only if a claims history or loss run document is attached, even one that says there were no claims." },
    claims: {
      type: "array",
      items: { type: "object", properties: { date: cited, type: cited, amount: cited, status: cited }, required: ["date", "type", "amount", "status"] },
    },
  },
  required: ["insured_name", "business", "operations", "annual_revenue", "employees", "effective_date", "coverages", "prior_carrier", "stated_total_insured_value", "locations", "claims_history_provided", "claims"],
};

const READER_SYSTEM = `You read commercial insurance submissions for an underwriting assistant at Tarnfield Commercial Insurance.
You are given every document in one submission, each line numbered.
Extract the facts asked for. For every fact give the document id, the line number and the exact words copied from that line.
Rules:
- Use only what the documents say. Never infer, estimate, calculate or fill in a value. If no document states it, the value is null.
- A blank cell in a spreadsheet means the value was not given: return null for it.
- stated_total_insured_value is the total the broker or applicant states in the application form or covering note. Do not take it from the schedule's own total row, and do not add the locations up yourself.
- Take location values from the schedule of locations, one entry per location row.
- The quote is the few words that state the value, copied character for character from that one line: for a spreadsheet row, quote the cell and not the whole row. Never include the "[line N]" marker in a quote and never change a character.
- If a sentence continues onto the next line, give the line where it starts.`;

type Cited = { value: string | null; doc: string | null; line: number | null; quote: string | null };

function toFact(key: string, label: string, group: string, c: Cited | undefined, docs: Doc[], required: boolean, numeric = false): Fact {
  if (!c || c.value == null || String(c.value).trim() === "") return { key, label, group, value: null, source: null, check: "missing", required };
  const value = String(c.value).trim();
  const doc = docs.find((d) => d.id === c.doc);
  // Drop any line marker the model copied by mistake; the check below is against the raw lines.
  const quote = (c.quote ?? "").replace(/\[line \d+\]/g, " ").replace(/\s+/g, " ").trim();
  let line = c.line ?? 0;
  let ok = false;
  if (doc && quote) {
    // A sentence in a PDF can wrap onto the next line, so a quote may span two lines.
    const has = (n: number) => {
      const l = doc.lines.find((x) => x.n === n);
      const next = doc.lines.find((x) => x.n === n + 1);
      return Boolean(l && (norm(l.text).includes(norm(quote)) || (next && norm(l.text + next.text).includes(norm(quote)) && norm(l.text).length > 0)));
    };
    if (has(line)) ok = true;
    else {
      // The agent may be off by a line. Look for the quote elsewhere in the same document.
      const found = doc.lines.find((l) => has(l.n));
      if (found) {
        line = found.n;
        ok = true;
      }
    }
    // The value itself must be in the quote. For money and years, compare the digits.
    if (ok) {
      const here = doc.lines.find((x) => x.n === line)?.text ?? "";
      const next = doc.lines.find((x) => x.n === line + 1)?.text ?? "";
      const v = numeric ? value.replace(/[^\d]/g, "") : norm(value);
      const q = numeric ? quote.replace(/[^\d]/g, "") : norm(quote);
      // Either the quote states the value, or (for a sentence that wraps) the cited lines do.
      if (v && !q.includes(v) && (numeric || !norm(here + next).includes(v))) ok = false;
    }
  }
  return {
    key, label, group, value, required,
    source: doc ? { doc: doc.id, filename: doc.filename, line, quote } : null,
    check: ok ? "verified" : "unverified",
  };
}

export function computeValueCheck(facts: Fact[], previous?: ValueCheck): ValueCheck {
  const stated = money(facts.find((f) => f.key === "stated_total_insured_value")?.value);
  const parts = facts.filter((f) => /^loc\d+\.(building_value|contents_value|business_income_value)$/.test(f.key));
  const nums = parts.map((f) => money(f.value));
  const computed = parts.length && nums.every((n) => n != null) ? (nums as number[]).reduce((a, b) => a + b, 0) : null;
  const match = stated != null && computed != null && stated === computed;
  return { stated, computed, match, difference: stated != null && computed != null ? computed - stated : 0, resolved: match ? undefined : previous?.resolved };
}

export function agreedValue(v: ValueCheck | undefined): number | null {
  if (!v) return null;
  if (v.match) return v.computed;
  return v.resolved?.value ?? null;
}

async function finish(s: Submission, name: keyof Submission["agents"], label: string, started: number, tokens: { input: number; output: number; model: string }, output: unknown, extra: Partial<AgentRun> = {}) {
  const run: AgentRun = { agent: label, model: tokens.model, at: new Date().toISOString(), ms: Date.now() - started, tokens: { input: tokens.input, output: tokens.output }, output, ...extra };
  (s.agents as Record<string, unknown>)[name] = run;
  return run;
}

export async function runReader(s: Submission, docs: Doc[]) {
  const started = Date.now();
  type Out = Record<string, Cited> & { locations: Record<string, Cited>[]; claims: Record<string, Cited>[]; claims_history_provided: boolean };
  const { data, usage } = await jsonCall<Out>({ system: READER_SYSTEM, user: docsForPrompt(docs), schema: READER_SCHEMA });

  const facts: Fact[] = [
    toFact("insured_name", "Named insured", "Insured", data.insured_name, docs, true),
    toFact("business", "Nature of business", "Insured", data.business, docs, true),
    toFact("operations", "Operations", "Insured", data.operations, docs, false),
    toFact("annual_revenue", "Annual revenue", "Insured", data.annual_revenue, docs, true, true),
    toFact("employees", "Employees", "Insured", data.employees, docs, false, true),
    toFact("coverages", "Coverage requested", "Coverage", data.coverages, docs, true),
    toFact("effective_date", "Effective date", "Coverage", data.effective_date, docs, true),
    toFact("prior_carrier", "Current carrier", "Coverage", data.prior_carrier, docs, false),
    toFact("stated_total_insured_value", "Total insured value, as stated", "Values", data.stated_total_insured_value, docs, true, true),
  ];
  (data.locations ?? []).forEach((l, i) => {
    const g = `Location ${i + 1}`;
    const k = `loc${i + 1}`;
    facts.push(
      toFact(`${k}.address`, "Address", g, l.address, docs, true),
      toFact(`${k}.city`, "City", g, l.city, docs, true),
      toFact(`${k}.state`, "State", g, l.state, docs, true),
      toFact(`${k}.building_value`, "Building value", g, l.building_value, docs, true, true),
      toFact(`${k}.contents_value`, "Contents value", g, l.contents_value, docs, true, true),
      toFact(`${k}.business_income_value`, "Business income value", g, l.business_income_value, docs, true, true),
      toFact(`${k}.year_built`, "Year built", g, l.year_built, docs, true, true),
      toFact(`${k}.construction`, "Construction", g, l.construction, docs, true),
      toFact(`${k}.sprinklered`, "Sprinklered", g, l.sprinklered, docs, true),
    );
  });
  facts.push({
    key: "claims_history", label: "Five-year claims history", group: "Claims", required: true,
    value: data.claims_history_provided ? `Claims history document received; it lists ${(data.claims ?? []).length} claim(s)` : null,
    source: null, check: data.claims_history_provided ? "verified" : "missing",
  });
  (data.claims ?? []).forEach((c, i) => {
    const g = `Claim ${i + 1}`;
    const k = `claim${i + 1}`;
    facts.push(
      toFact(`${k}.date`, "Date of loss", g, c.date, docs, false, true),
      toFact(`${k}.type`, "Type", g, c.type, docs, false),
      toFact(`${k}.amount`, "Total incurred", g, c.amount, docs, false, true),
      toFact(`${k}.status`, "Status", g, c.status, docs, false),
    );
  });

  s.facts = facts;
  s.insured = facts.find((f) => f.key === "insured_name")?.value ?? null;
  s.checks = { value: computeValueCheck(facts) };
  const verified = facts.filter((f) => f.check === "verified").length;
  const unverified = facts.filter((f) => f.check === "unverified").map((f) => f.key);
  const missing = facts.filter((f) => f.check === "missing").map((f) => f.key);
  const notes = [`Code checked every quote against the cited line: ${verified} verified, ${unverified.length} not found at source, ${missing.length} not stated in any document.`];
  await finish(s, "reader", "Reader", started, usage, { facts_extracted: facts.length, verified, unverified, missing }, { guardrail_notes: notes });
  await record(s.id, AGENT_ACTOR, "agent_reader", {
    model: usage.model, documents: docs.map((d) => d.filename), facts_extracted: facts.length, verified_at_source: verified,
    not_found_at_source: unverified, not_stated: missing, value_check: s.checks.value,
  });
}

// ---------------------------------------------------------------------------------------------
// 2. Gap finder
// ---------------------------------------------------------------------------------------------
const GAPS_SCHEMA = {
  type: "object",
  properties: {
    conflicts: {
      type: "array",
      description: "Places where two documents disagree, or where a document contradicts itself. Empty if none.",
      items: {
        type: "object",
        properties: { item: { type: "string" }, why: { type: "string" }, fact_keys: { type: "array", items: { type: "string" } } },
        required: ["item", "why", "fact_keys"],
      },
    },
    email_needed: { type: "boolean" },
    email_subject: { type: "string" },
    email_body: { type: "string", description: "Plain text email to the broker asking only for what is missing or contradictory. Short, specific and polite. Empty string if no email is needed." },
  },
  required: ["conflicts", "email_needed", "email_subject", "email_body"],
};

const GAPS_SYSTEM = `You help an underwriting assistant at Tarnfield Commercial Insurance get a submission complete.
You are given the documents, the facts already extracted, and a list of required items that our system found missing or could not confirm.
Do two things:
1. Look for conflicts: places where documents disagree with each other (for example the covering note and the schedule give different totals or a different number of locations). Report only real conflicts you can point to. Do not repeat the missing items.
2. If anything is missing, unconfirmed or in conflict, draft one email to the broker asking for exactly those things. Name each item and the location or document it relates to. Do not ask for anything that is already provided. Do not promise terms, a quote or a decision. Sign it "Underwriting Operations, Tarnfield Commercial Insurance". The assistant will read and send it; you do not send anything.
If nothing is missing and there are no conflicts, set email_needed to false.`;

export async function runGaps(s: Submission, docs: Doc[]) {
  const started = Date.now();
  const v = s.checks.value!;
  const issues: Issue[] = [];
  for (const f of s.facts) {
    if (f.required && f.check === "missing") issues.push({ kind: "missing", item: `${f.group}: ${f.label}`, why: "Not stated in any document received.", fact_keys: [f.key] });
    if (f.check === "unverified") issues.push({ kind: "unverified", item: `${f.group}: ${f.label}`, why: `The agent reported "${f.value}" but our check could not find it on the line it cited. A person must confirm it against the document.`, fact_keys: [f.key] });
  }
  if (v.stated != null && v.computed != null && !v.match) {
    issues.push({ kind: "conflict", item: "Total insured value", why: `The application states ${usd(v.stated)} but the location values add up to ${usd(v.computed)}, a difference of ${usd(Math.abs(v.difference))}.`, fact_keys: ["stated_total_insured_value"] });
  }
  const factList = s.facts.map((f) => `${f.key} = ${f.value ?? "(not stated)"}`).join("\n");
  const { data, usage } = await jsonCall<{ conflicts: { item: string; why: string; fact_keys: string[] }[]; email_needed: boolean; email_subject: string; email_body: string }>({
    system: GAPS_SYSTEM,
    user: `SUBMISSION ${s.id} from ${s.broker}\n\nFOUND BY OUR SYSTEM:\n${issues.map((i) => `- [${i.kind}] ${i.item}: ${i.why}`).join("\n") || "- nothing"}\n\nEXTRACTED FACTS:\n${factList}\n\n${docsForPrompt(docs)}`,
    schema: GAPS_SCHEMA,
  });
  const keys = new Set(s.facts.map((f) => f.key));
  for (const c of data.conflicts ?? []) {
    if (/total insured value/i.test(c.item) && issues.some((i) => i.item === "Total insured value")) continue;
    issues.push({ kind: "conflict", item: c.item, why: c.why, fact_keys: (c.fact_keys ?? []).filter((k) => keys.has(k)) });
  }
  s.checks.issues = issues;
  const email: BrokerEmail | undefined = issues.length && data.email_body.trim() ? { subject: data.email_subject, body: data.email_body } : undefined;
  s.agents.email = email;
  await finish(s, "gaps", "Gap finder", started, usage, { issues: issues.length, email_drafted: Boolean(email) }, {
    guardrail_notes: ["Missing items and the insured value check are computed by code, not by the model.", "The email is a draft. Only a person can send it."],
  });
  await record(s.id, AGENT_ACTOR, "agent_gap_finder", { model: usage.model, issues, email_drafted: Boolean(email) });
}

// ---------------------------------------------------------------------------------------------
// 3. Appetite checker (uses tools)
// ---------------------------------------------------------------------------------------------
const APPETITE_SYSTEM = `You check a commercial insurance submission against Tarnfield's appetite guide for an underwriter.
Use the tools to read the guide sections you need, to get the location totals, and to look the insured up in the policy system. Read every guide section before you answer.
Then answer with JSON only, in this shape:
{"findings":[{"rule_id":"IN-2","result":"within|exception|outside|cannot_assess","explanation":"one or two sentences","fact_keys":["business"]}]}
Rules:
- One finding for every guide rule that is relevant to this submission. Skip rules that plainly do not apply.
- "exception" means the guide says refer. "outside" means the guide says it is outside appetite. "within" means the rule is met. "cannot_assess" means the fact you need is missing.
- Base every finding on the facts given. Name the fact keys you relied on. Never assume a missing fact.
- You do not decide anything and you do not recommend quote or decline. You only report how the facts compare with the guide.`;

export async function runAppetite(s: Submission) {
  const started = Date.now();
  const v = s.checks.value!;
  const tiv = agreedValue(v) ?? v.computed ?? v.stated;
  const locKeys = [...new Set(s.facts.filter((f) => /^loc\d+\./.test(f.key)).map((f) => f.key.split(".")[0]))];
  const get = (k: string) => s.facts.find((f) => f.key === k)?.value ?? null;

  const { text, calls, usage } = await toolAgent({
    system: APPETITE_SYSTEM,
    user: `SUBMISSION ${s.id}\nGuide in force: ${GUIDE_VERSION}\n\nFACTS:\n${s.facts.map((f) => `${f.key} = ${f.value ?? "(not stated)"}`).join("\n")}`,
    tools: [
      { name: "read_guide_section", description: "Read every rule in one section of the appetite guide.", parametersJsonSchema: { type: "object", properties: { section: { type: "string", enum: [...new Set(RULES.map((r) => r.section))] } }, required: ["section"] } },
      { name: "get_location_totals", description: "Get the total value of each location and of the whole submission, added up by the system.", parametersJsonSchema: { type: "object", properties: {} } },
      { name: "search_policy_system", description: "Look up earlier submissions and policies for an insured name in Tarnfield's policy system.", parametersJsonSchema: { type: "object", properties: { insured_name: { type: "string" } }, required: ["insured_name"] } },
    ],
    handlers: {
      read_guide_section: (a) => RULES.filter((r) => r.section === a.section).map((r) => ({ rule_id: r.id, guide_says: r.outcome, text: r.text })),
      get_location_totals: () => ({
        locations: locKeys.map((k) => {
          const parts = ["building_value", "contents_value", "business_income_value"].map((p) => money(get(`${k}.${p}`)));
          return { location: k, city: get(`${k}.city`), state: get(`${k}.state`), total: parts.every((p) => p != null) ? (parts as number[]).reduce((x, y) => x + y, 0) : null };
        }),
        total_insured_value: tiv,
        stated_by_broker: v.stated,
        matches: v.match,
      }),
      search_policy_system: async (a) => {
        const name = String(a.insured_name ?? "").toLowerCase().split(/[ ,]/)[0];
        const r = await db().execute("SELECT id, payload FROM policy_records WHERE submission_id = 'history'");
        const hits = r.rows.map((x) => JSON.parse(String(x.payload))).filter((p) => name && String(p.insured).toLowerCase().includes(name));
        return hits.length ? hits : { result: "No earlier records for this insured." };
      },
    },
  });

  // The tool-using turn ends in free text. A second, schema-bound call turns it into findings
  // whose result can only be one of four values, so a loosely worded answer cannot slip through.
  const structured = await jsonCall<{ findings: { rule_id: string; result: string; explanation: string; fact_keys: string[] }[] }>({
    system: `Convert an appetite review into structured findings. Keep each finding's meaning exactly. result must be: "within" when the rule is met or does not trigger, "exception" when the guide says refer, "outside" when the guide says outside appetite, "cannot_assess" only when a fact needed for the rule is missing. Do not add or drop findings.`,
    user: `GUIDE RULES:\n${guideAsText()}\n\nREVIEW TO CONVERT:\n${text}`,
    schema: {
      type: "object",
      properties: {
        findings: {
          type: "array",
          items: {
            type: "object",
            properties: {
              rule_id: { type: "string", enum: RULES.map((r) => r.id) },
              result: { type: "string", enum: ["within", "exception", "outside", "cannot_assess"] },
              explanation: { type: "string" },
              fact_keys: { type: "array", items: { type: "string" } },
            },
            required: ["rule_id", "result", "explanation", "fact_keys"],
          },
        },
      },
      required: ["findings"],
    },
  });
  usage.input += structured.usage.input;
  usage.output += structured.usage.output;
  const parsed = structured.data;
  const notes: string[] = [];
  const keys = new Set(s.facts.map((f) => f.key));
  const findings: Finding[] = [];
  for (const f of parsed.findings ?? []) {
    const rule = ruleById(f.rule_id);
    if (!rule) {
      notes.push(`Dropped a finding that cited rule "${f.rule_id}", which is not in the guide.`);
      continue;
    }
    const result = (["within", "exception", "outside", "cannot_assess"].includes(f.result) ? f.result : "cannot_assess") as Finding["result"];
    findings.push({ rule_id: rule.id, rule_text: rule.text, result, explanation: f.explanation, fact_keys: (f.fact_keys ?? []).filter((k) => keys.has(k)) });
  }
  // Four rules are plain arithmetic or presence checks. Code settles them, so a model slip on a
  // mechanical rule can never send a file the wrong way. The agent's judgement stays for the rest.
  const missingKeys = s.facts.filter((f) => f.required && f.check === "missing").map((f) => f.key);
  const locMissing = missingKeys.filter((k) => /^loc\d+\.(year_built|construction|sprinklered)$/.test(k));
  const settled: Record<string, { result: Finding["result"]; explanation: string; fact_keys: string[] }> = {
    "CL-1": missingKeys.includes("claims_history")
      ? { result: "cannot_assess", explanation: "No claims history document was received with the submission.", fact_keys: ["claims_history"] }
      : { result: "within", explanation: `${get("claims_history")}.`, fact_keys: ["claims_history"] },
    "BL-4": locMissing.length
      ? { result: "cannot_assess", explanation: `Not provided: ${locMissing.join(", ")}.`, fact_keys: locMissing }
      : { result: "within", explanation: "Year built, construction and sprinkler status are provided for every location.", fact_keys: [] },
    "VL-1": v.match
      ? { result: "within", explanation: `The stated total ${usd(v.stated)} equals the sum of the location values.`, fact_keys: ["stated_total_insured_value"] }
      : v.resolved
        ? { result: "within", explanation: `The stated total ${usd(v.stated)} differed from the sum ${usd(v.computed)}. ${v.resolved.by} set the agreed value at ${usd(v.resolved.value)}.`, fact_keys: ["stated_total_insured_value"] }
        : { result: "exception", explanation: `The stated total ${usd(v.stated)} does not equal the sum of the location values ${usd(v.computed)}.`, fact_keys: ["stated_total_insured_value"] },
    "AU-2": tiv != null && tiv > CUO_TIV_LIMIT
      ? { result: "exception", explanation: `Total insured value ${usd(tiv)} is above ${usd(CUO_TIV_LIMIT)}.`, fact_keys: ["stated_total_insured_value"] }
      : { result: "within", explanation: `Total insured value ${usd(tiv)} is not above ${usd(CUO_TIV_LIMIT)}.`, fact_keys: ["stated_total_insured_value"] },
  };
  // Two more that code can settle in the clear-cut direction only. If a building predates 1970
  // or a state is off the list, the agent's finding stands, because the guide allows judgement there.
  const years = locKeys.map((k) => parseInt(get(`${k}.year_built`) ?? "", 10));
  if (years.length && years.every((y) => y >= 1970)) {
    settled["BL-1"] = { result: "within", explanation: `Every building was built in 1970 or later (${years.join(", ")}).`, fact_keys: locKeys.map((k) => `${k}.year_built`) };
  }
  const states = locKeys.map((k) => (get(`${k}.state`) ?? "").trim().toUpperCase());
  if (states.length && states.every((st) => ACCEPTED_STATES.includes(st))) {
    settled["ST-1"] = { result: "within", explanation: `All locations are in accepted states (${[...new Set(states)].join(", ")}).`, fact_keys: locKeys.map((k) => `${k}.state`) };
    for (let i = findings.length - 1; i >= 0; i--) if (findings[i].rule_id === "ST-2") findings.splice(i, 1);
  }
  for (const [id, fix] of Object.entries(settled)) {
    const rule = ruleById(id)!;
    const i = findings.findIndex((f) => f.rule_id === id);
    if (i >= 0 && findings[i].result !== fix.result) notes.push(`Rule ${id} is a mechanical check. The agent said "${findings[i].result}"; code set it to "${fix.result}".`);
    const entry: Finding = { rule_id: id, rule_text: rule.text, ...fix };
    if (i >= 0) findings[i] = entry;
    else findings.push(entry);
  }
  // AU-1 only restates the routing rule, which code applies below.
  for (let i = findings.length - 1; i >= 0; i--) if (findings[i].rule_id === "AU-1") findings.splice(i, 1);
  findings.sort((a, b) => RULES.findIndex((r) => r.id === a.rule_id) - RULES.findIndex((r) => r.id === b.rule_id));

  if (!calls.some((c) => c.name === "read_guide_section")) notes.push("The agent answered without reading the guide. Treat its findings with caution.");

  // Routing is decided by code from Dana's two rules, never by the model.
  const reasons: string[] = [];
  let route: Route = "underwriter";
  const exceptions = findings.filter((f) => f.result === "exception" || f.result === "outside");
  if (exceptions.length) {
    route = "senior_underwriter";
    reasons.push(`Guide exception: ${exceptions.map((f) => f.rule_id).join(", ")}. Any exception is referred, whatever the size.`);
  }
  if (tiv != null && tiv > CUO_TIV_LIMIT) {
    route = "cuo";
    reasons.push(`Total insured value ${usd(tiv)} is above ${usd(CUO_TIV_LIMIT)}: goes to the Chief Underwriting Officer.`);
  }
  if (!reasons.length) reasons.push("No guide exception found and the value is within underwriter authority.");
  s.checks.findings = findings;
  s.checks.route = route;
  s.checks.route_reasons = reasons;
  await finish(s, "appetite", "Appetite checker", started, usage, { findings: findings.length, exceptions: exceptions.map((f) => f.rule_id), route }, { tool_calls: calls, guardrail_notes: [...notes, "Who may decide is set by code from the guide's authority rules, not by the model."] });
  await record(s.id, AGENT_ACTOR, "agent_appetite_checker", { model: usage.model, guide: GUIDE_VERSION, tool_calls: calls.map((c) => ({ name: c.name, args: c.args })), findings, route, route_reasons: reasons, notes });
}

// ---------------------------------------------------------------------------------------------
// 4. Brief writer
// ---------------------------------------------------------------------------------------------
const BRIEF_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string", description: "Four to six plain sentences an underwriter can read in thirty seconds: who the insured is, what they want, the values, the claims, and what stands out." },
    recommendation: { type: "string", enum: ["quote", "decline", "refer", "wait_for_broker"] },
    reasons: {
      type: "array",
      items: {
        type: "object",
        properties: { text: { type: "string" }, rule_ids: { type: "array", items: { type: "string" } }, fact_keys: { type: "array", items: { type: "string" } } },
        required: ["text", "rule_ids", "fact_keys"],
      },
    },
    open_questions: { type: "array", items: { type: "string" }, description: "Things the underwriter may want to ask or check that the documents do not answer." },
  },
  required: ["summary", "recommendation", "reasons", "open_questions"],
};
const BRIEF_SYSTEM = `You write the one-page brief an underwriter at Tarnfield Commercial Insurance reads before deciding on a submission.
You are given the confirmed facts, what is missing, how the facts compare with the appetite guide, and who has authority to decide.
Write the summary, then recommend one of: quote, decline, refer, wait_for_broker.
Rules:
- You recommend. A person decides. Say "recommend", never "we will" or "approved".
- If required information is missing, recommend wait_for_broker unless the submission is outside appetite regardless.
- If the guide shows an exception or the value is above the authority limit, recommend refer.
- If a finding is outside appetite, recommend decline and say which rule.
- Recommend quote only when nothing is missing and there is no exception.
- Every reason must name the guide rule ids and fact keys it rests on. Use only the facts given. Do not invent figures.
- Do not suggest a price, rate or premium.`;

export async function runBrief(s: Submission) {
  const started = Date.now();
  const c: Checks = s.checks;
  const { data, usage } = await jsonCall<Brief>({
    system: BRIEF_SYSTEM,
    user: `SUBMISSION ${s.id} from ${s.broker}\n\nFACTS:\n${s.facts.map((f) => `${f.key} = ${f.value ?? "(not stated)"}`).join("\n")}\n\nOPEN ITEMS:\n${(c.issues ?? []).map((i) => `- [${i.kind}] ${i.item}: ${i.why}`).join("\n") || "- none"}\n\nINSURED VALUE CHECK: stated ${usd(c.value?.stated)}, locations add up to ${usd(c.value?.computed)}, ${c.value?.match ? "they match" : "THEY DO NOT MATCH"}.\n\nAPPETITE FINDINGS:\n${(c.findings ?? []).map((f) => `- ${f.rule_id} ${f.result}: ${f.explanation}`).join("\n") || "- none"}\n\nAUTHORITY: this file must be decided by: ${c.route}. ${(c.route_reasons ?? []).join(" ")}\n\nGUIDE:\n${guideAsText()}`,
    schema: BRIEF_SCHEMA,
  });
  const notes: string[] = [];
  const ruleIds = new Set(RULES.map((r) => r.id));
  const keys = new Set(s.facts.map((f) => f.key));
  data.reasons = (data.reasons ?? []).map((r) => ({ text: r.text, rule_ids: (r.rule_ids ?? []).filter((x) => ruleIds.has(x)), fact_keys: (r.fact_keys ?? []).filter((k) => keys.has(k)) }));
  const original = data.recommendation;
  const hasOutside = (c.findings ?? []).some((f) => f.result === "outside");
  const missingRequired = (c.issues ?? []).some((i) => i.kind === "missing");
  if (data.recommendation === "quote" && missingRequired) data.recommendation = "wait_for_broker";
  if (data.recommendation === "quote" && c.route !== "underwriter") data.recommendation = "refer";
  if (data.recommendation === "quote" && hasOutside) data.recommendation = "refer";
  if (original !== data.recommendation) notes.push(`The agent recommended "${original}". Code changed it to "${data.recommendation}" because the guide's rules do not allow a quote recommendation here.`);
  s.agents.briefData = data;
  if (s.status === "new") s.status = "prepared";
  await finish(s, "brief", "Brief writer", started, usage, data, { guardrail_notes: [...notes, "The brief is advice. The decision endpoint accepts only a named person."] });
  await record(s.id, AGENT_ACTOR, "agent_brief_writer", { model: usage.model, recommendation: data.recommendation, reasons: data.reasons, summary: data.summary, notes });
}
