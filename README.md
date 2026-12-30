# Tarnfield Submission Desk

Submission intake and underwriting triage for Tarnfield Commercial Insurance, a fictional insurer. Built for the Lyzr challenge brief.

Agents prepare each broker submission. A person makes every decision to quote, decline or refer. Every submission keeps a record of the information used, the recommendation, who decided and why.

**Live:** https://tarnfield-submission-desk-teal.vercel.app (no login; switch between people with the menu at the top right)

## What the client told me, and what I built from it

| What Dana Whitfield said | What the product does |
|---|---|
| Underwriters stopped using last year's extraction tool "because they couldn't see where a figure came from." | Every extracted value carries the document, line number and exact words it came from. Click a value and the line is highlighted in the broker's document. Code, not the model, checks that the quoted words really are on that line. If they are not, the value is marked "Not found at source" and the file cannot be confirmed until a person fixes it. |
| "My main concern is a wrong insured value, because the price depends on it." | The total is added up by code from the location values and compared with the figure the broker stated. If they differ, nothing is sent to the policy system until a named person sets the agreed value and says how they established it. No agent can set it. |
| "Any exception is referred, whatever its size, and anything above $50 million total insured value goes to the Chief Underwriting Officer." | Who may decide is computed in code from those two rules. An underwriter without authority can refer but cannot quote or decline. |
| Reviewers "pick files at random and ask what information we had and why we decided as we did." Today that is free-text notes. | An append-only record per submission: what arrived, what each agent did and with which tools, every change a person made, and the decision with its reason and whether it differed from the agent's recommendation. The Audit page has a "pick a file at random" button. |
| About four in ten submissions arrive with something missing. An assistant spends about 45 minutes on each. | The gap finder lists what is missing and drafts the email to the broker. The assistant edits and sends it. |
| The policy system has an API that can create and read records. | Confirmed facts are written to a policy system stand-in through an API, replacing keying by hand. The appetite agent reads earlier records from it. |

## The agents

Four agents, each with one job. They run on a real model through the Gemini API. None of them can quote, decline or refer: they have no tool for it, and the decision endpoint accepts only a signed-in underwriter.

1. **Reader.** Reads every document in the submission (PDF, spreadsheet, CSV, email text) and extracts the facts, each with its source line.
2. **Gap finder.** Reports conflicts between documents and drafts the email to the broker.
3. **Appetite checker.** A tool-using agent. It reads the guide section by section, asks the system for location totals, and searches the policy system for earlier dealings with the insured. It reports how the facts compare with each rule.
4. **Brief writer.** Writes the underwriter's brief and a recommendation, with each reason tied to guide rules and facts.

After each agent, plain code checks its work:

- Quotes are verified against the cited line.
- Missing required fields and the insured value check are computed, not asked of the model.
- Some guide rules are plain presence or arithmetic checks (claims history received, building details present, values add up, the $50 million limit, every building built in 1970 or later, every state on the accepted list). Code settles those and notes when it overrules the agent.
- A finding that cites a rule that does not exist is dropped.
- A "quote" recommendation is overruled if information is missing, there is a guide exception, or the value is above authority. The record notes when this happens.

Code: `lib/agents.ts` (agents and checks), `lib/llm.ts` (the only file that talks to the model), `lib/actions.ts` (what people can do, and the authority rules), `lib/audit.ts` (the record).

## Assumptions

The brief left these open. Where I asked the client, the answer is noted.

**Appetite guide.** The real guide is a 22-page PDF that Dana could not share. I wrote a 15-rule stand-in (`lib/appetite.ts`, shown on the Appetite guide page). Only the two authority rules, AU-1 and AU-2, come from the client. In production the guide would be loaded from the client's document and versioned each quarter.

**What a submission contains.** An application form, a schedule of locations and values, a claims history and a covering note, as PDFs and spreadsheets. This is from the brief.

**Fields the policy system needs.** Dana did not have the list. I assumed: named insured, business, coverage, start date, total insured value, and for each location the address, year built, construction and sprinkler status.

**Required before a quote.** I assumed: all of the above, the three values for each location, annual revenue and a five-year claims history.

**Roles and authority.** Underwriting assistant, underwriter, senior underwriter (takes referrals for guide exceptions), Chief Underwriting Officer (takes anything above $50 million), and compliance (read only). The senior underwriter tier is my assumption. The brief only says a file is referred "to someone with higher authority".

**Sign-in.** There is no real login. A menu at the top right switches between named people. In production this would be the client's single sign-on, and the name on each record entry would come from it.

**What the record must show and for how long.** Dana did not know the specific shortfalls or the retention period. I assumed the record must show: every document received, every extracted value and its source, every change by a person, the agent's recommendation, the decision, the decider and the reason. Nothing is ever deleted. Retention would be set to the client's legal requirement.

**The record is tamper-evident, not tamper-proof.** Each entry stores a hash of the entry before it, so an edited or removed entry is detected. Someone with full database access could rebuild the whole chain. In production the latest hash would be written to storage the application cannot change.

**Where the time goes.** Dana had no breakdown and said the three-day figure is not confirmed. I assumed the delay is mostly files waiting to be read and waiting on brokers, so the inbox shows how long each file has waited and the product removes the keying and the first-pass check.

**Email.** The product does not connect to a real mailbox. Sample submissions are loaded as if they had arrived in the shared inbox, and emails to brokers go to an outbox table.

**Data.** All eight sample submissions, the brokers, the people and the policy system history are invented. The files are real PDFs, spreadsheets and a CSV, generated by `scripts/make-samples.ts` and parsed at intake like any upload.

## What I chose to finish, and what I left out

Finished: the path from a submission arriving to a recorded human decision, for one file at a time, with the checks above.

Left out on purpose:

- Pricing, quote documents and anything after the decision.
- A real mailbox connection and broker replies coming back in.
- Uploading a new submission through the screen.
- Scanned or handwritten documents. The reader works on text PDFs and spreadsheets.
- Real logins and permissions.
- Measured accuracy. I have run the agents on the eight sample files, which is a demonstration and not an evaluation. Before real use I would build a test set from past submissions and measure how often each field is right.

## The sample files

| File | Insured | What it shows |
|---|---|---|
| TCI-2701 | Delmar Print Works | Year built missing for one location: wait for the broker |
| TCI-2702 | Orrin Cold Storage | Refrigerated storage is a guide exception: refer |
| TCI-2703 | Harlow Distribution | Clean file within appetite |
| TCI-2704 | Benning Hotels | $62.4 million, above the limit: Chief Underwriting Officer |
| TCI-2705 | Lakefront Self Storage | Broker states $9.6 million, locations add up to $11.9 million |
| TCI-2706 | Tolland Furniture | Frame building from 1962, fire claims, declined before |
| TCI-2707 | Kessler Machine Shop | No claims history sent, and a Florida location |
| TCI-2708 | Ridgeway Foods | Four claims in five years, one above $250,000 |

## Run it

```
npm install
```

Create `.env.local` with a Gemini API key from https://aistudio.google.com/apikey:

```
GEMINI_API_KEY=your-key
```

```
npm run dev
```

Open http://localhost:3000. The sample submissions load on first visit. "Reset demo" on the inbox clears everything and reloads them.

Optional settings: `GEMINI_MODELS` (comma-separated, tried in order when a model is busy), `TURSO_DATABASE_URL` and `TURSO_AUTH_TOKEN` (a hosted libSQL database; without them a local file is used).

## Stack

Next.js, TypeScript, libSQL (SQLite), the Google Gen AI SDK, `unpdf` and SheetJS for reading files.

Built by me, with the help of Claude Code as the main agent.
