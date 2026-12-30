import { GUIDE_VERSION, RULES } from "@/lib/appetite";

export default function Guide() {
  const sections = [...new Set(RULES.map((r) => r.section))];
  return (
    <>
      <h1>Appetite guide</h1>
      <p className="muted">{GUIDE_VERSION}. Tarnfield&apos;s real guide is a 22-page PDF that was not shared, so these rules were written for the demo. The two authority rules (AU-1, AU-2) are the client&apos;s own.</p>
      {sections.map((sec) => (
        <div className="card" key={sec}>
          <h2>{sec}</h2>
          <table>
            <tbody>
              {RULES.filter((r) => r.section === sec).map((r) => (
                <tr key={r.id} id={r.id}>
                  <td className="nowrap"><b>{r.id}</b></td>
                  <td><span className={`chip ${r.outcome === "accept" ? "ok" : r.outcome === "outside" ? "bad" : "warn"}`}>{{ accept: "Accepted / required", refer: "Refer", outside: "Outside appetite" }[r.outcome]}</span></td>
                  <td>{r.text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </>
  );
}
