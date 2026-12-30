"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { age, api, REC, ROUTE_LABEL, STATUS, usd } from "@/components/api";

type Row = {
  id: string; received_at: string; broker: string; subject: string; status: string; insured: string | null; route: string | null;
  open_items: number; recommendation: string | null; value: { stated: number | null; computed: number | null; match: boolean; resolved?: { value: number } } | null;
  last_decision: { action: string; by: string } | null; email_sent: boolean; facts_confirmed: boolean;
};
const STEPS = ["read", "gaps", "appetite", "brief"];

export default function Inbox() {
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => api<Row[]>("/api/submissions").then(setRows).catch((e) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  async function prepareAll() {
    setErr(null);
    for (const r of (rows ?? []).filter((x) => x.status === "new")) {
      for (const step of STEPS) {
        setBusy(`${r.id}: ${step}`);
        try {
          await api(`/api/submissions/${r.id}/run`, { step });
        } catch (e) {
          setErr((e as Error).message);
          setBusy(null);
          load();
          return;
        }
      }
      await load();
    }
    setBusy(null);
  }

  if (!rows) return <p className="muted">{err ?? "Loading the inbox…"}</p>;
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const open = rows.filter((r) => r.status !== "decided");
  const oldest = open.length ? open.reduce((a, b) => (a.received_at < b.received_at ? a : b)) : null;

  return (
    <>
      <div className="row spread" style={{ marginBottom: 12 }}>
        <div>
          <h1>Submissions inbox</h1>
          <p className="muted">New business from brokers. Agents prepare each file. A person makes every decision to quote, decline or refer.</p>
        </div>
        <div className="row">
          {busy && <span className="chip info">Agents working on {busy}</span>}
          <button className="primary" disabled={Boolean(busy) || count("new") === 0} onClick={prepareAll}>Prepare all new files ({count("new")})</button>
          <button
            disabled={Boolean(busy)}
            onClick={async () => {
              if (!confirm("Reset the demo? This clears every file, decision and audit entry and reloads the sample submissions.")) return;
              setBusy("resetting");
              await api("/api/reset", {});
              await load();
              setBusy(null);
            }}
          >
            Reset demo
          </button>
        </div>
      </div>
      {err && <div className="note bad">{err}</div>}
      <div className="tiles">
        <div className="tile"><span className="muted small">New</span><b>{count("new")}</b></div>
        <div className="tile"><span className="muted small">Prepared by agents</span><b>{count("prepared")}</b></div>
        <div className="tile"><span className="muted small">Waiting on broker</span><b>{count("awaiting_broker")}</b></div>
        <div className="tile"><span className="muted small">Ready for decision</span><b>{count("ready") + count("referred")}</b></div>
        <div className="tile"><span className="muted small">Decided</span><b>{count("decided")}</b></div>
        <div className="tile"><span className="muted small">Oldest open file</span><b>{oldest ? age(oldest.received_at) : "none"}</b></div>
      </div>
      <div className="card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr><th>Waiting</th><th>File</th><th>Broker</th><th>Status</th><th>Open items</th><th>Insured value</th><th>Who decides</th><th>Agent recommends</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const [sl, sc] = STATUS[r.status] ?? [r.status, "plain"];
              const v = r.value;
              return (
                <tr key={r.id} className="click" onClick={() => router.push(`/s/${r.id}`)}>
                  <td className="nowrap">{r.status === "decided" ? <span className="muted">closed</span> : age(r.received_at)}</td>
                  <td><b>{r.insured ?? r.subject}</b><div className="muted small">{r.id} · {r.subject}</div></td>
                  <td>{r.broker}</td>
                  <td>
                    <span className={`chip ${sc}`}>{sl}</span>
                    {r.last_decision && <div className="small muted">{r.last_decision.action} by {r.last_decision.by}</div>}
                  </td>
                  <td>{r.status === "new" ? <span className="muted">not read yet</span> : r.open_items ? <span className="chip warn">{r.open_items} open</span> : <span className="chip ok">complete</span>}</td>
                  <td className="nowrap">
                    {!v ? <span className="muted">not read yet</span> : v.match ? usd(v.computed) : v.resolved ? <>{usd(v.resolved.value)} <span className="chip ok">resolved</span></> : <span className="chip bad">does not add up</span>}
                  </td>
                  <td>{r.route ? ROUTE_LABEL[r.route] : <span className="muted">n/a</span>}</td>
                  <td>{r.recommendation ? <span className={`chip ${REC[r.recommendation][1]}`}>{REC[r.recommendation][0]}</span> : <span className="muted">n/a</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="muted small">Sample data. Tarnfield Commercial Insurance and every broker, insured and person named here are fictional.</p>
    </>
  );
}
