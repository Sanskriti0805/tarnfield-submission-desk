import { db } from "./db";
import { record } from "./audit";
import { agreedValue, computeValueCheck, usd } from "./agents";
import { save } from "./store";
import type { User } from "./users";
import type { Decision, Route, Submission } from "./types";

// Everything a person can do to a file. Each action checks who is asking, changes the file and
// writes one audit entry. The decision rules live here, in code, not in a prompt.
export class Refused extends Error {}
const now = () => new Date().toISOString();
const canWork = (u: User) => u.role !== "compliance";
const RANK: Record<string, number> = { underwriter: 1, senior_underwriter: 2, cuo: 3 };

export async function editFact(s: Submission, u: User, key: string, value: string, reason: string) {
  if (!canWork(u)) throw new Refused("Compliance has read-only access.");
  if (s.status === "decided") throw new Refused("This file is decided. Its record cannot change.");
  const f = s.facts.find((x) => x.key === key);
  if (!f) throw new Refused("No such field.");
  if (reason.trim().length < 5) throw new Refused("Say briefly why you are changing this.");
  const from = f.value;
  f.value = value.trim() || null;
  f.check = f.value ? "human" : "missing";
  f.edit = { from, by: u.name, at: now(), reason: reason.trim() };
  s.checks.value = computeValueCheck(s.facts, s.checks.value);
  s.checks.facts_confirmed = undefined;
  if (key === "insured_name") s.insured = f.value;
  await save(s);
  await record(s.id, u, "field_changed_by_person", { field: key, from, to: f.value, reason: reason.trim(), agent_source: f.source });
}

export async function resolveValue(s: Submission, u: User, value: number, reason: string) {
  if (!canWork(u)) throw new Refused("Compliance has read-only access.");
  const v = s.checks.value;
  if (!v) throw new Refused("Run the agents first.");
  if (v.match) throw new Refused("The values already agree.");
  if (!(value > 0)) throw new Refused("Enter the correct total insured value.");
  if (reason.trim().length < 10) throw new Refused("Say how you established the correct value, for example who at the broker confirmed it.");
  v.resolved = { value, by: u.name, at: now(), reason: reason.trim() };
  s.checks.facts_confirmed = undefined;
  await save(s);
  await record(s.id, u, "insured_value_resolved", { stated_by_broker: v.stated, sum_of_locations: v.computed, agreed_value: value, reason: reason.trim() });
}

export async function sendBrokerEmail(s: Submission, u: User, subject: string, body: string) {
  if (u.role !== "assistant" && !RANK[u.role]) throw new Refused("Only an assistant or underwriter can write to the broker.");
  if (!body.trim()) throw new Refused("The email is empty.");
  await db().execute({ sql: "INSERT INTO outbox (submission_id, at, to_addr, subject, body, sent_by) VALUES (?,?,?,?,?,?)", args: [s.id, now(), s.broker_email, subject, body, u.name] });
  const drafted = s.agents.email?.body ?? "";
  s.agents.email = { subject, body, sent: { by: u.name, at: now() } };
  if (s.status !== "decided") s.status = "awaiting_broker";
  await save(s);
  await record(s.id, u, "broker_email_sent", { to: s.broker_email, subject, body, edited_from_agent_draft: drafted.trim() !== body.trim() });
}

export async function confirmFacts(s: Submission, u: User) {
  if (u.role !== "assistant" && !RANK[u.role]) throw new Refused("Only an assistant or underwriter can confirm the file.");
  if (!s.agents.reader) throw new Refused("Run the agents first.");
  const tiv = agreedValue(s.checks.value);
  if (tiv == null) throw new Refused("The insured value is not agreed. Resolve the difference first: the price depends on it.");
  const unverified = s.facts.filter((f) => f.check === "unverified");
  if (unverified.length) throw new Refused(`${unverified.length} field(s) could not be found at the source. Open each one, check the document and correct or re-enter it first.`);
  s.checks.facts_confirmed = { by: u.name, at: now() };

  // Hand-off to the policy system through its API, replacing the keying by hand.
  const get = (k: string) => s.facts.find((f) => f.key === k)?.value ?? null;
  const locs = [...new Set(s.facts.filter((f) => /^loc\d+\./.test(f.key)).map((f) => f.key.split(".")[0]))];
  const payload = {
    kind: "new_submission", submission_ref: s.id, status: "Awaiting underwriter decision",
    insured: get("insured_name"), business: get("business"), coverage: get("coverages"), start_date: get("effective_date"),
    insured_value: tiv, insured_value_basis: s.checks.value?.match ? "Stated total equals sum of locations" : `Resolved by ${s.checks.value?.resolved?.by}`,
    locations: locs.map((k) => ({ address: get(`${k}.address`), city: get(`${k}.city`), state: get(`${k}.state`), year_built: get(`${k}.year_built`), construction: get(`${k}.construction`), sprinklered: get(`${k}.sprinklered`) })),
    claims: get("claims_history"), broker: s.broker, confirmed_by: u.name,
    missing: s.facts.filter((f) => f.required && f.check === "missing").map((f) => `${f.group}: ${f.label}`),
  };
  const id = s.policy_record_id ?? `PS-${Math.floor(92000 + Math.random() * 7999)}`;
  await db().execute({ sql: "INSERT OR REPLACE INTO policy_records (id, submission_id, created_at, created_by, payload) VALUES (?,?,?,?,?)", args: [id, s.id, now(), u.name, JSON.stringify(payload)] });
  s.policy_record_id = id;
  if (s.status === "prepared" || s.status === "awaiting_broker") s.status = "ready";
  await save(s);
  await record(s.id, u, "facts_confirmed_and_sent_to_policy_system", {
    policy_record: id, insured_value_sent: tiv, basis: payload.insured_value_basis,
    fields: s.facts.length, verified_at_source: s.facts.filter((f) => f.check === "verified").length,
    entered_by_person: s.facts.filter((f) => f.check === "human").map((f) => f.key), still_missing: payload.missing,
  });
}

export function whoMayDecide(s: Submission): Route {
  return s.checks.route ?? "underwriter";
}

export async function decide(s: Submission, u: User, action: Decision["action"], reason: string) {
  if (!RANK[u.role]) throw new Refused("Only an underwriter can decide. Agents and assistants cannot.");
  if (s.status === "decided") throw new Refused("This file is already decided.");
  if (!s.agents.briefData) throw new Refused("The agents have not finished preparing this file.");
  if (reason.trim().length < 20) throw new Refused("Write your reasons. Audit asks why each file was decided as it was.");
  const need = whoMayDecide(s);
  if (action !== "refer") {
    if (RANK[u.role] < RANK[need]) throw new Refused(`This file needs ${need === "cuo" ? "the Chief Underwriting Officer" : "a senior underwriter"}: ${(s.checks.route_reasons ?? []).join(" ")} You can refer it.`);
    if (action === "quote") {
      if (!s.checks.facts_confirmed) throw new Refused("The facts have not been confirmed by a person yet.");
      const missing = s.facts.filter((f) => f.required && f.check === "missing");
      if (missing.length) throw new Refused(`Cannot quote with required information missing: ${missing.map((f) => `${f.group} ${f.label}`).join("; ")}.`);
      if (agreedValue(s.checks.value) == null) throw new Refused("The insured value is not agreed.");
    }
  }
  const rec = s.agents.briefData.recommendation;
  const d: Decision = { action, by: u.name, role: u.role, at: now(), reason: reason.trim(), agent_recommendation: rec, differs_from_recommendation: rec !== action };
  if (action === "refer") {
    d.referred_to = RANK[need] > RANK[u.role] ? need : u.role === "underwriter" ? "senior_underwriter" : "cuo";
    s.status = "referred";
  } else {
    s.status = "decided";
  }
  s.decisions.push(d);
  if (s.policy_record_id) {
    const r = await db().execute({ sql: "SELECT payload FROM policy_records WHERE id = ?", args: [s.policy_record_id] });
    if (r.rows[0]) {
      const p = JSON.parse(String(r.rows[0].payload));
      p.status = action === "quote" ? "Quote to be issued" : action === "decline" ? "Declined" : `Referred to ${d.referred_to}`;
      p.decided_by = u.name;
      await db().execute({ sql: "UPDATE policy_records SET payload = ? WHERE id = ?", args: [JSON.stringify(p), s.policy_record_id] });
    }
  }
  await save(s);
  await record(s.id, u, action === "refer" ? "referred_by_person" : "decision_by_person", {
    decision: action, reason: d.reason, decided_by: u.name, role: u.role, referred_to: d.referred_to ?? null,
    agent_recommendation: rec, differs_from_agent_recommendation: d.differs_from_recommendation,
    insured_value_used: usd(agreedValue(s.checks.value)), guide_findings: (s.checks.findings ?? []).map((f) => `${f.rule_id}: ${f.result}`),
    open_items_at_decision: (s.checks.issues ?? []).map((i) => i.item), facts_confirmed_by: s.checks.facts_confirmed?.by ?? null,
  });
}
