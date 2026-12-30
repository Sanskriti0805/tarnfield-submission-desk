"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "./api";

type Me = { user: { id: string; name: string; title: string }; users: { id: string; name: string; title: string }[]; agentsReady: boolean; model: string };

export default function Header() {
  const path = usePathname();
  const router = useRouter();
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => {
    api<Me>("/api/me").then(setMe).catch(() => {});
  }, []);
  const nav = [["/", "Inbox"], ["/audit", "Audit record"], ["/guide", "Appetite guide"], ["/policy-system", "Policy system"]];
  return (
    <>
      <div className="top">
        <Link href="/" className="brand">Tarnfield<small>Submission Desk</small></Link>
        <nav>
          {nav.map(([h, l]) => (
            <Link key={h} href={h} className={(h === "/" ? path === "/" || path.startsWith("/s/") : path.startsWith(h)) ? "on" : ""}>{l}</Link>
          ))}
        </nav>
        {me && (
          <label className="row" style={{ gap: 8 }}>
            <span className="small" style={{ opacity: 0.8 }}>Signed in as</span>
            <select
              value={me.user.id}
              onChange={async (e) => {
                await api("/api/me", { id: e.target.value });
                window.location.reload();
                router.refresh();
              }}
            >
              {me.users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}, {u.title}</option>
              ))}
            </select>
          </label>
        )}
      </div>
      {me && !me.agentsReady && <div className="banner">The agents are not connected: no model key is set on this server, so files cannot be prepared. Everything else works.</div>}
    </>
  );
}
