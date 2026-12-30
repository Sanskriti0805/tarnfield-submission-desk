"use client";
import { useEffect, useState } from "react";
import { api, when } from "@/components/api";

type Rec = { id: string; submission_id: string; created_at: string; created_by: string; payload: Record<string, unknown> };

export default function PolicySystem() {
  const [recs, setRecs] = useState<Rec[] | null>(null);
  useEffect(() => {
    api<Rec[]>("/api/policy-system/records").then(setRecs);
  }, []);
  return (
    <>
      <h1>Policy system (stand-in)</h1>
      <p className="muted">This page stands in for Tarnfield&apos;s existing policy system. The Submission Desk writes to it through an API only after a person confirms the facts, and the appetite agent reads earlier records from it.</p>
      {!recs ? <p className="muted">Loading…</p> : recs.map((r) => (
        <div className="card legacy" key={r.id}>
          <div className="row spread"><b>RECORD {r.id}</b><span>{r.submission_id === "history" ? "EARLIER RECORD" : `FROM SUBMISSION DESK ${r.submission_id}`} · {when(r.created_at)} · {r.created_by}</span></div>
          <pre className="json" style={{ background: "#fbfaf3", maxHeight: 340 }}>{JSON.stringify(r.payload, null, 2)}</pre>
        </div>
      ))}
    </>
  );
}
