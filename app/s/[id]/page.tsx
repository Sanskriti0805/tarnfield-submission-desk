"use client";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { age, api, REC, ROUTE_LABEL, STATUS, usd, when } from "@/components/api";
import RecordTimeline, { type Ev } from "@/components/Record";
import type { AgentRun, Doc, Fact, Submission } from "@/lib/types";

type Payload = { submission: Submission; docs: Doc[]; events: Ev[]; chain: { ok: boolean; brokenAt: number | null } };
type Me = { user: { id: string; name: string; role: string; title: string }; agentsReady: boolean };
const STEPS: [string, keyof Submission["agents"], string, string][] = [
  ["read", "reader", "1. Reader", "Reads every document and pulls out the facts, with the line each came from"],
  ["gaps", "gaps", "2. Gap finder", "Lists what is missing or contradictory and drafts the email to the broker"],
  ["appetite", "appetite", "3. Appetite checker", "Compares the facts with the appetite guide and looks up the policy system"],
  ["brief", "brief", "4. Brief writer", "Writes the underwriter's brief and a recommendation"],
];
const CHECK: Record<string, [string, string, string]> = {
  verified: ["Found at source", "ok", "Our check found these exact words on the cited line of the broker's document."],
  unverified: ["Not found at source", "bad", "The agent gave this value but our check could not find it on the line it cited. Check the document."],
  missing: ["Not provided", "warn", "No document in the submission states this."],
  human: ["Entered by a person", "info", "A person typed or corrected this value."],
};

export default function File({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [data, setData] = useState<Payload | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [tab, setTab] = useState<"work" | "record">("work");

  const load = useCallback(async () => {
    const d = await api<Payload>(`/api/submissions/${id}`);
    setData(d);
    setDocId((cur) => cur ?? d.docs[0]?.id ?? null);
    return d;
  }, [id]);
  useEffect(() => {
    // Loading the file when the page opens; state is set after the request returns.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load().catch((e) => setErr(e.message));
    api<Me>("/api/me").then(setMe).catch(() => {});
  }, [load]);

  const act = async (body: Record<string, unknown>) => {
    setErr(null);
    try {
      await api(`/api/submissions/${id}/action`, body);
      await load();
      return true;
    } catch (e) {
      setErr((e as Error).message);
      return false;
    }
  };
  const runAgents = async () => {
    setErr(null);
    for (const [step, , label] of STEPS) {
      setRunning(label);
      try {
        await api(`/api/submissions/${id}/run`, { step });
        await load();
      } catch (e) {
        setErr((e as Error).message);
        break;
      }
    }
    setRunning(null);
  };

  const s = data?.submission;
  const groups = useMemo(() => {
    const m = new Map<string, Fact[]>();
    for (const f of s?.facts ?? []) m.set(f.group, [...(m.get(f.group) ?? []), f]);
    return [...m.entries()];
  }, [s?.facts]);

  if (!data || !s) return <p className="muted">{err ?? "Opening the file…"}</p>;
  const selected = s.facts.find((f) => f.key === sel) ?? null;
  const doc = data.docs.find((d) => d.id === docId) ?? data.docs[0];
  const hitLine = selected?.source && selected.source.doc === doc?.id ? selected.source.line : null;
  const [sl, sc] = STATUS[s.status];
  const role = me?.user.role ?? "";
  const readOnly = role === "compliance";
  const canDecide = ["underwriter", "senior_underwriter", "cuo"].includes(role);
  const v = s.checks.value;
  const brief = s.agents.briefData;
  const pick = (f: Fact) => {
    setSel(f.key);
    if (f.source) {
      setDocId(f.source.doc);
      setTimeout(() => document.getElementById(`ln-${f.source!.line}`)?.scrollIntoView({ block: "center", behavior: "smooth" }), 60);
    }
  };

  return (
    <>
      <div className="row spread" style={{ marginBottom: 10 }}>
        <div>
          <div className="small"><Link href="/">← Inbox</Link></div>
          <h1>{s.insured ?? s.subject}</h1>
          <p className="muted">{s.id} · from {s.broker} · received {when(s.received_at)} ({age(s.received_at)} ago) · <span className={`chip ${sc}`}>{sl}</span></p>
        </div>
        <div className="tabs noprint" style={{ margin: 0 }}>
          <button className={tab === "work" ? "on" : ""} onClick={() => setTab("work")}>Work the file</button>
          <button className={tab === "record" ? "on" : ""} onClick={() => setTab("record")}>Audit record ({data.events.length})</button>
        </div>
      </div>
      {err && <div className="note bad">{err}</div>}

      {tab === "record" ? (
        <div className="card">
          <div className="row spread"><h2>Record for {s.id}</h2><button className="noprint" onClick={() => window.print()}>Print or save as PDF</button></div>
          <p className="muted">What information we had, what the agents recommended, who decided and why.</p>
          <RecordTimeline events={data.events} chain={data.chain} />
        </div>
      ) : (
        <>
          <div className="card">
            <div className="row spread">
              <h2>Agents</h2>
              {!readOnly && s.status !== "decided" && (
                <button className="primary" disabled={Boolean(running) || !me?.agentsReady} onClick={runAgents}>
                  {running ? `Working: ${running}` : s.agents.reader ? "Run the agents again" : "Prepare this file"}
                </button>
              )}
            </div>
            <div className="steps">
              {STEPS.map(([, key, label, what]) => {
                const run = s.agents[key] as AgentRun | undefined;
                return (
                  <div key={key} className={`step ${running === label ? "run" : run ? "done" : ""}`} style={{ flex: 1 }}>
                    <b>{label}</b>
                    <span className="small muted">{what}</span>
                    {run && (
                      <details className="small" style={{ marginTop: 4 }}>
                        <summary>Done in {(run.ms / 1000).toFixed(1)}s · how it worked</summary>
                        <div className="muted">Model {run.model} · {run.tokens.input + run.tokens.output} tokens</div>
                        {(run.guardrail_notes ?? []).map((n, i) => <div key={i} className="note">{n}</div>)}
                        {run.tool_calls?.length ? <><div>Tools it used:</div>{run.tool_calls.map((c, i) => <pre key={i} className="json">{c.name}({JSON.stringify(c.args)}){"\n→ "}{JSON.stringify(c.result).slice(0, 600)}</pre>)}</> : null}
                      </details>
                    )}
                  </div>
                );
              })}
            </div>
            {!s.agents.reader && <p className="muted" style={{ marginTop: 10 }}>The agents have not read this file yet. The broker&apos;s documents are on the right.</p>}
          </div>

          <div className="split">
            <div>
              {brief && (
                <div className="card">
                  <div className="row spread">
                    <h2>Underwriter&apos;s brief</h2>
                    <span>Agent recommends: <span className={`chip ${REC[brief.recommendation][1]}`}>{REC[brief.recommendation][0]}</span></span>
                  </div>
                  <p>{brief.summary}</p>
                  {brief.reasons.map((r, i) => (
                    <div key={i} className="note">
                      {r.text}{" "}
                      {r.rule_ids.map((x) => <Link key={x} href={`/guide#${x}`} className="chip plain" style={{ marginRight: 4 }}>{x}</Link>)}
                      {r.fact_keys.map((k) => <button key={k} className="quiet small" onClick={() => { const f = s.facts.find((x) => x.key === k); if (f) pick(f); }}>{k}</button>)}
                    </div>
                  ))}
                  {brief.open_questions.length > 0 && <><h3 style={{ marginTop: 10 }}>Questions you may want to ask</h3><ul style={{ margin: 0, paddingLeft: 18 }}>{brief.open_questions.map((q, i) => <li key={i}>{q}</li>)}</ul></>}
                  <p className="muted small" style={{ marginTop: 8 }}>This is advice from an agent. It cannot quote, decline or refer.</p>
                </div>
              )}

              {v && <ValuePanel s={s} act={act} readOnly={readOnly} onPick={() => { const f = s.facts.find((x) => x.key === "stated_total_insured_value"); if (f) pick(f); }} />}

              {s.checks.findings && (
                <div className="card">
                  <div className="row spread"><h2>Against the appetite guide</h2><span>Who may decide: <span className={`chip ${s.checks.route === "underwriter" ? "ok" : "warn"}`}>{ROUTE_LABEL[s.checks.route!]}</span></span></div>
                  {(s.checks.route_reasons ?? []).map((r, i) => <p key={i} className="small">{r}</p>)}
                  <table>
                    <tbody>
                      {s.checks.findings.map((f, i) => (
                        <tr key={i}>
                          <td className="nowrap"><Link href={`/guide#${f.rule_id}`}><b>{f.rule_id}</b></Link></td>
                          <td><span className={`chip ${f.result === "within" ? "ok" : f.result === "outside" ? "bad" : "warn"}`}>{{ within: "Within", exception: "Exception: refer", outside: "Outside appetite", cannot_assess: "Cannot assess" }[f.result]}</span></td>
                          <td>
                            {f.explanation}
                            <div className="muted small">Guide: {f.rule_text}</div>
                            {f.fact_keys.map((k) => <button key={k} className="quiet small" onClick={() => { const x = s.facts.find((y) => y.key === k); if (x) pick(x); }}>{k}</button>)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {s.checks.issues && <GapsPanel key={`${s.agents.email?.subject}:${s.agents.email?.body?.length}:${Boolean(s.agents.email?.sent)}`} s={s} act={act} readOnly={readOnly} pick={(k) => { const f = s.facts.find((x) => x.key === k); if (f) pick(f); }} />}

              {s.facts.length > 0 && (
                <div className="card">
                  <div className="row spread">
                    <h2>Facts from the submission</h2>
                    <span className="small muted">Click any value to see where it came from</span>
                  </div>
                  {groups.map(([g, fs]) => (
                    <div className="group" key={g}>
                      <h3>{g}</h3>
                      {fs.map((f) => (
                        <div key={f.key} className={`fact ${sel === f.key ? "sel" : ""}`} onClick={() => pick(f)}>
                          <span className="lab">{f.label}{f.required ? "" : " (optional)"}</span>
                          <span className={`val ${f.value ? "" : "none"}`}>{f.value ?? "not provided"}</span>
                          <span className={`chip ${CHECK[f.check][1]}`} title={CHECK[f.check][2]}>{CHECK[f.check][0]}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <ConfirmBar s={s} act={act} readOnly={readOnly} />
                </div>
              )}

              {brief && <DecisionPanel s={s} act={act} canDecide={canDecide} role={role} />}
            </div>

            <div className="card sticky">
              <h2>Broker&apos;s documents</h2>
              {selected && <FactDetail key={`${selected.key}:${selected.value}`} f={selected} act={act} readOnly={readOnly || s.status === "decided"} />}
              <div className="tabs">
                {data.docs.map((d) => <button key={d.id} className={d.id === doc?.id ? "on" : ""} onClick={() => setDocId(d.id)}>{d.filename}</button>)}
              </div>
              {doc && (
                <>
                  <div className="doc">
                    {doc.lines.map((l) => (
                      <div key={l.n} id={`ln-${l.n}`} className={`ln ${hitLine === l.n ? "hit" : ""}`}><span>{l.n}</span><span>{l.text}</span></div>
                    ))}
                  </div>
                  <p className="small muted" style={{ marginTop: 6 }}>Text as read from the file, line by line. <a href={`/api/files/${doc.id}`} target="_blank">Open the original {doc.filename}</a></p>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

type Act = (b: Record<string, unknown>) => Promise<boolean>;

function FactDetail({ f, act, readOnly }: { f: Fact; act: Act; readOnly: boolean }) {
  const [edit, setEdit] = useState(false);
  const [val, setVal] = useState(f.value ?? "");
  const [why, setWhy] = useState("");
  const [label, cls, expl] = CHECK[f.check];
  return (
    <div className={`note ${cls === "ok" ? "ok" : cls === "bad" ? "bad" : cls === "warn" ? "warn" : "info"}`} style={{ marginBottom: 10 }}>
      <div className="row spread">
        <div><span className="muted">{f.group} · {f.label}: </span><b>{f.value ?? "not provided"}</b></div>
        <span className={`chip ${cls}`}>{label}</span>
      </div>
      <div className="small">{expl}</div>
      {f.source && <div className="small">Source: <b>{f.source.filename}</b>, line {f.source.line}. Quoted: “{f.source.quote}”</div>}
      {f.edit && <div className="small">Changed by {f.edit.by} on {when(f.edit.at)} from “{f.edit.from ?? "blank"}”. Reason: {f.edit.reason}</div>}
      {!readOnly && !edit && <button className="quiet small" onClick={() => setEdit(true)}>Correct or enter this value</button>}
      {edit && (
        <div style={{ marginTop: 6, display: "grid", gap: 6 }}>
          <input value={val} onChange={(e) => setVal(e.target.value)} placeholder="Correct value" />
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Why (for example: broker confirmed by phone, or misread from the schedule)" />
          <div className="row"><button className="primary" onClick={async () => { if (await act({ type: "edit_fact", key: f.key, value: val, reason: why })) setEdit(false); }}>Save change</button><button onClick={() => setEdit(false)}>Cancel</button></div>
        </div>
      )}
    </div>
  );
}

function ValuePanel({ s, act, readOnly, onPick }: { s: Submission; act: Act; readOnly: boolean; onPick: () => void }) {
  const v = s.checks.value!;
  const [val, setVal] = useState("");
  const [why, setWhy] = useState("");
  const ok = v.match || Boolean(v.resolved);
  return (
    <div className="card" style={ok ? {} : { borderColor: "#d27570" }}>
      <div className="row spread"><h2>Insured value check</h2><span className={`chip ${v.match ? "ok" : v.resolved ? "ok" : "bad"}`}>{v.match ? "Adds up" : v.resolved ? "Resolved by a person" : "Does not add up"}</span></div>
      <p className="small muted">The price depends on this figure, so it is added up by code from the location values and compared with what the broker stated. An agent never sets it.</p>
      <div className="kv">
        <div>Stated by the broker</div><div><b>{usd(v.stated)}</b> <button className="quiet small" onClick={onPick}>show source</button></div>
        <div>Sum of the location values</div><div><b>{usd(v.computed)}</b></div>
        {!v.match && v.stated != null && v.computed != null && <><div>Difference</div><div><b style={{ color: "var(--bad)" }}>{usd(Math.abs(v.difference))}</b></div></>}
        {v.resolved && <><div>Agreed value</div><div><b>{usd(v.resolved.value)}</b>, set by {v.resolved.by}: {v.resolved.reason}</div></>}
      </div>
      {!ok && !readOnly && (
        <div style={{ marginTop: 10, display: "grid", gap: 6 }}>
          <div className="note bad">Nothing is sent to the policy system until a person settles this.</div>
          <div className="row">
            {v.stated != null && <button onClick={() => setVal(String(v.stated))}>Use the stated {usd(v.stated)}</button>}
            {v.computed != null && <button onClick={() => setVal(String(v.computed))}>Use the sum {usd(v.computed)}</button>}
          </div>
          <input value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d]/g, ""))} placeholder="Correct total insured value, in dollars" />
          <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="How you established it (for example: broker confirmed the schedule is current)" />
          <div><button className="primary" onClick={() => act({ type: "resolve_value", value: Number(val), reason: why })}>Set the agreed value</button></div>
        </div>
      )}
    </div>
  );
}

function GapsPanel({ s, act, readOnly, pick }: { s: Submission; act: Act; readOnly: boolean; pick: (k: string) => void }) {
  const issues = s.checks.issues ?? [];
  const email = s.agents.email;
  const [subject, setSubject] = useState(email?.subject ?? "");
  const [body, setBody] = useState(email?.body ?? "");
  return (
    <div className="card">
      <div className="row spread"><h2>Open items</h2>{issues.length ? <span className="chip warn">{issues.length} open</span> : <span className="chip ok">Nothing missing</span>}</div>
      {issues.map((i, n) => (
        <div key={n} className={`note ${i.kind === "missing" ? "warn" : "bad"}`}>
          <b>{{ missing: "Missing", conflict: "Conflict", unverified: "Needs checking" }[i.kind]}: {i.item}.</b> {i.why}
          {i.fact_keys.map((k) => <button key={k} className="quiet small" onClick={() => pick(k)}>show</button>)}
        </div>
      ))}
      {email && (
        <div style={{ marginTop: 10 }}>
          <h3>Email to the broker {email.sent ? `· sent by ${email.sent.by}, ${when(email.sent.at)}` : "· drafted by the agent, not sent"}</h3>
          <div className="small muted">To: {s.broker_email}</div>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} disabled={readOnly || Boolean(email.sent)} style={{ margin: "6px 0" }} />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} disabled={readOnly || Boolean(email.sent)} style={{ minHeight: 170 }} />
          {!email.sent && !readOnly && <div className="row" style={{ marginTop: 6 }}><button className="primary" onClick={() => act({ type: "send_email", subject, body })}>Send to broker</button><span className="small muted">You can edit it first. In this demo the email goes to an outbox, not to a real address.</span></div>}
        </div>
      )}
    </div>
  );
}

function ConfirmBar({ s, act, readOnly }: { s: Submission; act: Act; readOnly: boolean }) {
  const c = s.checks.facts_confirmed;
  if (c) return <div className="note ok">Confirmed by {c.by} on {when(c.at)} and sent to the policy system as record <Link href="/policy-system"><b>{s.policy_record_id}</b></Link>.</div>;
  if (readOnly || s.status === "decided") return null;
  return (
    <div className="row" style={{ marginTop: 8 }}>
      <button className="primary" onClick={() => act({ type: "confirm_facts" })}>Confirm the facts and send to the policy system</button>
      <span className="small muted">Replaces keying by hand. You are confirming what the agents read.</span>
    </div>
  );
}

function DecisionPanel({ s, act, canDecide, role }: { s: Submission; act: Act; canDecide: boolean; role: string }) {
  const [reason, setReason] = useState("");
  const rank: Record<string, number> = { underwriter: 1, senior_underwriter: 2, cuo: 3 };
  const need = s.checks.route ?? "underwriter";
  const hasAuthority = (rank[role] ?? 0) >= rank[need];
  return (
    <div className="card" style={{ borderColor: "#14323f", borderWidth: 2 }}>
      <h2>Decision</h2>
      {s.decisions.map((d, i) => (
        <div key={i} className="note" style={{ borderColor: "#d27570" }}>
          <b>{d.action.toUpperCase()}</b> by {d.by} on {when(d.at)}{d.referred_to ? `, referred to ${ROUTE_LABEL[d.referred_to]}` : ""}. {d.reason}
          <div className="small muted">Agent had recommended {d.agent_recommendation}{d.differs_from_recommendation ? ": the person decided differently" : ""}.</div>
        </div>
      ))}
      {s.status === "decided" ? (
        <p className="muted">This file is closed. Its record can no longer change.</p>
      ) : !canDecide ? (
        <p className="muted">Only an underwriter can decide. Sign in as an underwriter (top right) to quote, decline or refer.</p>
      ) : (
        <>
          <p>This file must be decided by: <b>{ROUTE_LABEL[need]}</b>. {!hasAuthority && "You can refer it, but not quote or decline."}</p>
          <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Your reasons. Internal audit and regulators read this." />
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" disabled={!hasAuthority} onClick={async () => { if (await act({ type: "decide", action: "quote", reason })) setReason(""); }}>Quote</button>
            <button className="danger" disabled={!hasAuthority} onClick={async () => { if (await act({ type: "decide", action: "decline", reason })) setReason(""); }}>Decline</button>
            <button onClick={async () => { if (await act({ type: "decide", action: "refer", reason })) setReason(""); }}>Refer to higher authority</button>
          </div>
        </>
      )}
    </div>
  );
}
