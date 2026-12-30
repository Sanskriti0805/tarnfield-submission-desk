import { GoogleGenAI, type Content, type FunctionDeclaration } from "@google/genai";

// The only file that talks to the model provider. Swapping providers means rewriting this file.
// Models are tried in order. If one is overloaded or slow, the next takes the request, and the
// audit record shows which model actually answered.
export const MODELS = (process.env.GEMINI_MODELS || "gemini-4-helium,gemini-3.8-flash,gemini-3.5-flash-lite").split(",").map((m) => m.trim()).filter(Boolean);
export const MODEL = MODELS[0];
export const llmReady = () => Boolean(process.env.GEMINI_API_KEY);

let ai: GoogleGenAI | null = null;
function client() {
  if (!llmReady()) throw new Error("No model key is configured (GEMINI_API_KEY). The agents cannot run without it.");
  if (!ai) ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return ai;
}

export type Usage = { input: number; output: number; model: string };
export type ToolCall = { name: string; args: Record<string, unknown>; result: unknown };

const TRANSIENT = /429|500|503|504|UNAVAILABLE|RESOURCE_EXHAUSTED|overloaded|high demand|timeout|timed out|aborted|fetch failed/i;

// Runs the request on the first model that answers. Two passes over the list before giving up.
async function onAnyModel<T>(fn: (model: string) => Promise<T>): Promise<{ res: T; model: string }> {
  let last: unknown;
  for (let pass = 0; pass < 2; pass++) {
    for (const model of MODELS) {
      try {
        return { res: await fn(model), model };
      } catch (e) {
        last = e;
        if (!TRANSIENT.test(String((e as Error)?.message ?? e))) throw e;
      }
    }
    await new Promise((r) => setTimeout(r, 2500));
  }
  throw last;
}
const HTTP = { timeout: 60_000 };

function parseJson<T>(text: string | undefined): T {
  const t = (text ?? "").trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  return JSON.parse(t) as T;
}

// One request, one schema-shaped JSON answer.
export async function jsonCall<T>(opts: { system: string; user: string; schema: unknown }): Promise<{ data: T; usage: Usage }> {
  const { res, model } = await onAnyModel((m) =>
    client().models.generateContent({
      model: m,
      contents: opts.user,
      config: { systemInstruction: opts.system, responseMimeType: "application/json", responseJsonSchema: opts.schema, temperature: 0, httpOptions: HTTP },
    }),
  );
  return {
    data: parseJson<T>(res.text),
    usage: { input: res.usageMetadata?.promptTokenCount ?? 0, output: res.usageMetadata?.candidatesTokenCount ?? 0, model },
  };
}

// A tool-using agent: the model decides which tools to call and when; our code runs them and
// returns the results until the model stops asking. Every call is returned for the audit record.
export async function toolAgent(opts: {
  system: string;
  user: string;
  tools: FunctionDeclaration[];
  handlers: Record<string, (args: Record<string, unknown>) => Promise<unknown> | unknown>;
  maxTurns?: number;
}): Promise<{ text: string; calls: ToolCall[]; usage: Usage }> {
  const contents: Content[] = [{ role: "user", parts: [{ text: opts.user }] }];
  const calls: ToolCall[] = [];
  const usage: Usage = { input: 0, output: 0, model: MODEL };
  for (let turn = 0; turn < (opts.maxTurns ?? 8); turn++) {
    // Stay on the model that answered the first turn, so one conversation is one model.
    const { res, model } = await onAnyModel((m) =>
      client().models.generateContent({
        model: turn === 0 ? m : usage.model,
        contents,
        config: { systemInstruction: opts.system, tools: [{ functionDeclarations: opts.tools }], temperature: 0, httpOptions: HTTP },
      }),
    );
    if (turn === 0) usage.model = model;
    usage.input += res.usageMetadata?.promptTokenCount ?? 0;
    usage.output += res.usageMetadata?.candidatesTokenCount ?? 0;
    const fcs = res.functionCalls ?? [];
    if (fcs.length === 0) return { text: res.text ?? "", calls, usage };
    const modelContent = res.candidates?.[0]?.content;
    if (modelContent) contents.push(modelContent);
    const parts = [];
    for (const fc of fcs) {
      const name = fc.name ?? "";
      const args = (fc.args ?? {}) as Record<string, unknown>;
      let result: unknown;
      try {
        result = opts.handlers[name] ? await opts.handlers[name](args) : { error: `unknown tool ${name}` };
      } catch (e) {
        result = { error: String((e as Error).message) };
      }
      calls.push({ name, args, result });
      parts.push({ functionResponse: { name, response: { result } } });
    }
    contents.push({ role: "user", parts });
  }
  return { text: "", calls, usage };
}
