"use client";
export async function api<T = unknown>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((data as { error?: string }).error || `Request failed (${r.status})`);
  return data as T;
}
export const usd = (n: number | null | undefined) => (n == null ? "not stated" : "$" + n.toLocaleString("en-US"));
export function age(iso: string) {
  const h = (Date.now() - new Date(iso).getTime()) / 3600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${Math.round(h / 24)} days`;
}
export const when = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const ROUTE_LABEL: Record<string, string> = { underwriter: "Underwriter", senior_underwriter: "Senior underwriter", cuo: "Chief Underwriting Officer" };
export const STATUS: Record<string, [string, string]> = {
  new: ["New", "plain"], prepared: ["Prepared by agents", "info"], awaiting_broker: ["Waiting on broker", "warn"],
  ready: ["Ready for decision", "ok"], referred: ["Referred", "warn"], decided: ["Decided", "plain"],
};
export const REC: Record<string, [string, string]> = { quote: ["Quote", "ok"], decline: ["Decline", "bad"], refer: ["Refer", "warn"], wait_for_broker: ["Wait for broker", "warn"] };
