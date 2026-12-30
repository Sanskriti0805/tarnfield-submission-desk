import type { Line } from "./ingest";

export type Source = { doc: string; filename: string; line: number; quote: string };
export type Fact = {
  key: string;
  label: string;
  group: string;
  value: string | null;
  source: Source | null;
  // verified: our code found the agent's quote on the cited line. unverified: it did not.
  check: "verified" | "unverified" | "missing" | "human";
  required: boolean;
  edit?: { from: string | null; by: string; at: string; reason: string };
};
export type Doc = { id: string; filename: string; mime: string; lines: Line[] };

export type ValueCheck = {
  stated: number | null;
  computed: number | null;
  match: boolean;
  difference: number;
  resolved?: { value: number; by: string; at: string; reason: string };
};
export type Issue = { kind: "missing" | "conflict" | "unverified"; item: string; why: string; fact_keys: string[] };
export type Finding = { rule_id: string; rule_text: string; result: "within" | "exception" | "outside" | "cannot_assess"; explanation: string; fact_keys: string[] };
export type Route = "underwriter" | "senior_underwriter" | "cuo";
export type Checks = {
  value?: ValueCheck;
  issues?: Issue[];
  findings?: Finding[];
  route?: Route;
  route_reasons?: string[];
  facts_confirmed?: { by: string; at: string };
};
export type AgentRun = {
  agent: string;
  model: string;
  at: string;
  ms: number;
  tokens: { input: number; output: number };
  tool_calls?: { name: string; args: unknown; result: unknown }[];
  output: unknown;
  guardrail_notes?: string[];
};
export type Brief = {
  summary: string;
  recommendation: "quote" | "decline" | "refer" | "wait_for_broker";
  reasons: { text: string; rule_ids: string[]; fact_keys: string[] }[];
  open_questions: string[];
};
export type BrokerEmail = { subject: string; body: string; sent?: { by: string; at: string } };
export type Decision = {
  action: "quote" | "decline" | "refer";
  by: string;
  role: string;
  at: string;
  reason: string;
  agent_recommendation: string | null;
  differs_from_recommendation: boolean;
  referred_to?: Route;
};
export type Submission = {
  id: string;
  received_at: string;
  broker: string;
  broker_email: string;
  subject: string;
  cover_note: string;
  status: "new" | "prepared" | "awaiting_broker" | "ready" | "referred" | "decided";
  insured: string | null;
  facts: Fact[];
  checks: Checks;
  agents: { reader?: AgentRun; gaps?: AgentRun; appetite?: AgentRun; brief?: AgentRun; email?: BrokerEmail; briefData?: Brief };
  decisions: Decision[];
  policy_record_id: string | null;
};
