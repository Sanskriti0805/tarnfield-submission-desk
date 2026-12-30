"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, STATUS, when } from "@/components/api";
import RecordTimeline, { type Ev } from "@/components/Record";

type Row = { id: string; insured: string | null; subject: string; status: string; last_decision: { action: string; by: string; at: string } | null };
type Payload = { submission: { id: string; insured: string | null; subject: string; broker: string; received_at: string }; events: Ev[]; chain: { ok: boolean; brokenAt: number | null } };

export default function Audit() {
  const [rows, setRows] = useState<Row[]>([]);
  const [file, setFile] = useState<Payload | null>(null);
  useEffect(() => {
    api<Row[]>("/api/submissions").then(setRows);
  }, []);
  const open = (id: string) => api<Payload>(`/api/submissions/${id}`).then(setFile);
  return (
    <>
      <div className="row spread noprint" style={{ marginBottom: 12 }}>
        <div>
          <h1>Audit record</h1>
          <p className="muted">For any submission: what information we had, what the agents recommended, who decided and why. Entries cannot be edited or removed.</p>
        </div>
        <button className="primary" disabled={!rows.length} onClick={() => open(rows[Math.floor(Math.random() * rows.length)].id)}>Pick a file at random</button>
      </div>
      <div className="split">
        <div className="card noprint" style={{ padding: 0 }}>
          <table>
            <thead><tr><th>File</th><th>Status</th><th>Decision</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="click" onClick={() => open(r.id)}>
                  <td><b>{r.insured ?? r.subject}</b><div className="muted small">{r.id}</div></td>
                  <td><span className={`chip ${STATUS[r.status][1]}`}>{STATUS[r.status][0]}</span></td>
                  <td>{r.last_decision ? <>{r.last_decision.action} by {r.last_decision.by}<div className="muted small">{when(r.last_decision.at)}</div></> : <span className="muted">none yet</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          {!file ? (
            <p className="muted">Choose a file, or pick one at random the way a reviewer would.</p>
          ) : (
            <>
              <div className="row spread">
                <h2>{file.submission.insured ?? file.submission.subject} · {file.submission.id}</h2>
                <span className="row noprint"><Link href={`/s/${file.submission.id}`}>Open the file</Link><button onClick={() => window.print()}>Print or save as PDF</button></span>
              </div>
              <p className="muted small">From {file.submission.broker}, received {when(file.submission.received_at)}</p>
              <RecordTimeline events={file.events} chain={file.chain} />
            </>
          )}
        </div>
      </div>
    </>
  );
}
