"use client";
import { when } from "./api";

export type Ev = { seq: number; at: string; actor: string; actor_role: string; type: string; detail: Record<string, unknown>; hash: string };

const TITLES: Record<string, string> = {
  submission_received: "Submission received from the broker",
  agents_started_by_person: "A person asked the agents to prepare the file",
  agent_reader: "Agent read the documents and extracted the facts",
  agent_gap_finder: "Agent listed what is missing and drafted the broker email",
  agent_appetite_checker: "Agent compared the facts with the appetite guide",
  agent_brief_writer: "Agent wrote the brief and a recommendation",
  agent_failed: "An agent failed",
  field_changed_by_person: "A person changed a field",
  insured_value_resolved: "A person resolved the insured value",
  broker_email_sent: "A person sent the email to the broker",
  facts_confirmed_and_sent_to_policy_system: "A person confirmed the facts and sent them to the policy system",
  referred_by_person: "A person referred the file",
  decision_by_person: "A person decided the file",
};

function Detail({ type, d }: { type: string; d: Record<string, unknown> }) {
  const line = (k: string, v: unknown) => (v === null || v === undefined || v === "" ? null : <div key={k}><span className="muted">{k}: </span>{typeof v === "object" ? JSON.stringify(v) : String(v)}</div>);
  if (type === "decision_by_person" || type === "referred_by_person")
    return (
      <div className="note" style={{ borderColor: "#d27570" }}>
        <div><b>{String(d.decision).toUpperCase()}</b> by {String(d.decided_by)} ({String(d.role).replace("_", " ")}){d.referred_to ? `, referred to ${String(d.referred_to).replace("_", " ")}` : ""}</div>
        <div><span className="muted">Reason given: </span>{String(d.reason)}</div>
        <div><span className="muted">Agent had recommended: </span>{String(d.agent_recommendation)}{d.differs_from_agent_recommendation ? " (the person decided differently)" : " (same)"}</div>
        {line("Insured value used", d.insured_value_used)}
        {line("Guide findings at the time", (d.guide_findings as string[])?.join("; "))}
        {line("Open items at the time", (d.open_items_at_decision as string[])?.join("; ") || "none")}
        {line("Facts confirmed by", d.facts_confirmed_by)}
      </div>
    );
  if (type === "field_changed_by_person") return <div className="small">{String(d.field)}: “{String(d.from ?? "blank")}” changed to “{String(d.to ?? "blank")}”. Reason: {String(d.reason)}</div>;
  if (type === "insured_value_resolved") return <div className="small">Broker stated ${Number(d.stated_by_broker).toLocaleString()}, locations add up to ${Number(d.sum_of_locations).toLocaleString()}. Agreed value ${Number(d.agreed_value).toLocaleString()}. Reason: {String(d.reason)}</div>;
  if (type === "broker_email_sent") return <div className="small">To {String(d.to)}: “{String(d.subject)}”{d.edited_from_agent_draft ? " (the person edited the agent's draft)" : " (sent as the agent drafted it)"}</div>;
  return (
    <details className="small">
      <summary className="muted">What was recorded</summary>
      <pre className="json">{JSON.stringify(d, null, 2)}</pre>
    </details>
  );
}

export default function RecordTimeline({ events, chain }: { events: Ev[]; chain: { ok: boolean; brokenAt: number | null } }) {
  return (
    <>
      <div className={`note ${chain.ok ? "ok" : "bad"}`}>
        {chain.ok
          ? `Record intact: ${events.length} entries, each sealed with the one before it. Nothing has been edited or removed.`
          : `Record broken at entry ${chain.brokenAt}: an entry was changed or removed after it was written.`}
      </div>
      <div className="timeline">
        {events.map((e) => {
          const cls = e.type.includes("decision") || e.type.includes("referred") ? "decision" : e.actor_role === "agent" ? "agent" : e.actor_role === "system" ? "" : "person";
          return (
            <div key={e.seq} className={`ev ${cls}`}>
              <div><b>{TITLES[e.type] ?? e.type}</b></div>
              <div className="muted small">{when(e.at)} · {e.actor}{e.actor_role !== "agent" && e.actor_role !== "system" ? ` (${e.actor_role.replace("_", " ")})` : ""} · entry {e.seq} · seal {e.hash.slice(0, 10)}</div>
              <Detail type={e.type} d={e.detail} />
            </div>
          );
        })}
      </div>
    </>
  );
}
