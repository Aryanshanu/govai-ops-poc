# GovAI Ops — AI Governance Operationalization Platform

A practitioner-grade tool covering the full AI governance lifecycle: system inventory, four-dimension risk assessment, mitigation planning, quarterly metrics, incident response, crisis communications, and vendor due-diligence.

Single-page web app, persists to Supabase Postgres, and proxies AI analysis to any LLM provider (Anthropic, OpenAI, Google Gemini, OpenRouter, Groq, Together, DeepSeek, Ollama, or anything else that speaks the OpenAI Chat Completions API).

> **New here?** See [GETTING_STARTED.md](GETTING_STARTED.md) for a full walkthrough — from installing Node.js to exporting your first PDF report. **Operating beyond localhost?** Read [SECURITY.md](SECURITY.md) first.

## What's inside

Seven governance modules wired end-to-end:

1. **AI Inventory** — Document the system: ownership, data sources, decision impact, risk indicators.
2. **Risk Assessment** — Score 4 dimensions (Technical, Compliance, Business, Ethical) with Likelihood × Impact.
3. **Risk Mitigation** — Plan technical, process, and monitoring controls with owners and due dates.
4. **Metrics Dashboard** — Quarterly governance KPIs for the board.
5. **Incident Log** — Classify five common incident types and capture an audit record.
6. **Crisis Communications** — Draft audience-tailored messaging (leadership / customers / regulators / employees).
7. **Vendor Evaluation** — 31-point due-diligence checklist with tri-state tracking.

Every module has an ✨ AI button that sends the form contents to your configured LLM and renders a structured governance analysis. Every analysis is logged to an append-only audit table.

## Quick start

```bash
cd govai-ops-poc
npm install
cp .env.example .env      # placeholder values → demo mode
npm start                  # http://localhost:3000
```

With placeholders the app boots in **demo mode** — in-memory storage, stub AI responses, full UI working. Real persistence and real AI flip on the moment you fill in the matching `.env` values.

## Configuration

Edit `.env` and restart (`Ctrl+C`, `npm start`). All integrations are independent.

| Integration | What to configure | Docs |
|---|---|---|
| **Supabase Postgres** | `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` | [Setup →](GETTING_STARTED.md#step-4--set-up-supabase-free) |
| **AI provider** | `AI_PROVIDER` + `AI_API_KEY` + `AI_MODEL` (+ optional `AI_BASE_URL`) | [Provider options →](GETTING_STARTED.md#step-6--optional-add-a-real-ai-key) |
| **CORS allowlist** | `ALLOWED_ORIGINS` | [SECURITY.md →](SECURITY.md) |
| **Cost kill-switch** | `AI_RUNTIME_MODE=demo` | [SECURITY.md →](SECURITY.md) |
| **Bearer-token auth** | `API_TOKEN` (generate with `openssl rand -hex 32`) | [SECURITY.md →](SECURITY.md) |

Supported AI providers: **OpenAI**, **Anthropic Claude**, **Google Gemini**, **OpenRouter**, **Groq**, **Local Ollama**, and any OpenAI-compatible endpoint. The server auto-detects from the key prefix, or you can set `AI_PROVIDER` explicitly. The Demo/Real pill toggle in the UI lets you flip between stub and live; the server-side `AI_RUNTIME_MODE` is authoritative and overrides any client attempt to upgrade.

## Stack

- **Backend:** Node.js + Express, with `helmet`, `cors`, `express-rate-limit`, `morgan`
- **Database:** Supabase Postgres (`@supabase/supabase-js`), in-memory fallback for demo mode
- **AI:** Anthropic SDK + OpenAI-compatible `fetch` + Gemini `fetch`, stub fallback
- **PDF reports:** Puppeteer (lazy-loaded; first export downloads Chromium ~170 MB)
- **Realtime:** Server-Sent Events on `/api/events` — cross-tab refresh on edits
- **Frontend:** Single-page HTML + vanilla JS, no build step

## Repository layout

```
govai-ops-poc/
├── package.json
├── .env.example                 Copy to .env and fill in
├── .gitignore
├── README.md                    ← you are here
├── GETTING_STARTED.md           Full beginner walkthrough
├── SECURITY.md                  Threat model + patch ledger
├── supabase/
│   └── migrations/
│       └── 0001_init.sql        Run once in Supabase SQL Editor
├── server/
│   ├── index.js                 Express app, REST routes, hardening middleware, boot banner
│   ├── db.js                    Dual backend: Supabase or in-memory
│   ├── ai.js                    Multi-provider AI adapter + prompt-injection sanitizer + stub
│   ├── pdf.js                   Puppeteer report generator (lazy, HTML-escaped, outbound-blocked)
│   └── sse.js                   Server-Sent Events broadcaster
└── public/
    └── index.html               Single-page frontend
```

## API surface

| Method | Path                       | Auth*    | Rate limit | Purpose                                           |
|--------|----------------------------|----------|------------|---------------------------------------------------|
| GET    | `/api/health`              | none     | 30/min     | Liveness probe — returns `{ok:true}` only         |
| GET    | `/api/status`              | required | 30/min     | Detailed mode info: db, ai, provider, model, etc. |
| GET    | `/api/state`               | required | 120/min    | Full snapshot of all module states                |
| GET    | `/api/state/:module`       | required | 120/min    | One module's state                                |
| PUT    | `/api/state/:module`       | required | 120/min    | Upsert one module's state (body shape-guarded)    |
| POST   | `/api/ai/:module`          | required | 6/min      | Run AI analysis. Honors `X-AI-Mode: demo`         |
| GET    | `/api/ai/history/:module`  | required | 120/min    | Past AI analyses                                  |
| GET    | `/api/ai/latest/:module`   | required | 120/min    | Most recent AI analysis                           |
| GET    | `/api/export/json`         | required | 4/min      | Download full workspace JSON                      |
| GET    | `/api/export/pdf`          | required | 4/min      | Download server-rendered PDF                      |
| GET    | `/api/events`              | required | —          | SSE stream: `state-updated` / `ai-completed`      |

*Auth = `Authorization: Bearer $API_TOKEN`. When `API_TOKEN` is unset or shorter than 16 chars, auth is a no-op (POC default). For `/api/events`, EventSource cannot send headers — pass `?token=...` instead.

Valid `:module` values: `inventory`, `risk`, `mitigation`, `metrics`, `incident`, `crisis`, `vendor`.

## Database schema

Three tables, defined in `supabase/migrations/0001_init.sql`:

- **`workspace`** — POC seeds a single row `('default', 'Default Workspace')`.
- **`module_state(workspace_id, module, data jsonb, updated_at)`** — composite PK; one row per module. JSON blob storage so the frontend form-id keys persist without schema churn.
- **`ai_analysis(id, workspace_id, module, prompt, response, model, created_at)`** — append-only audit log of every AI call.

The migration disables RLS on all three tables so the publishable/anon key can read and write. Re-enable RLS and write `auth.uid()`-scoped policies before any multi-tenant deployment — see [SECURITY.md residual risks](SECURITY.md#residual-risks-intentionally-deferred-to-v030).

## Architecture notes

- **Server-authoritative AI mode** — `AI_RUNTIME_MODE` decides whether ✨ buttons hit a real LLM. The client `X-AI-Mode` header can only DOWNGRADE to demo; it can never upgrade. Closes the cost-burn vector.
- **Server-authoritative risk math** — Likelihood × Impact is recomputed in the PDF generator and AI prompt builder on read. The client display is informational only.
- **AI key custody** — All LLM calls go through the Express proxy. The browser never sees `AI_API_KEY`.
- **Prompt-injection guard** — User values are length-capped, control-char-stripped, marker-scanned, then wrapped in `<USER_DATA>` tags. System prompt has a hardened rule to treat that content as data only.
- **PDF safety** — `v()` HTML-escapes every interpolation; Puppeteer aborts all outbound network during PDF render so even a survived injection cannot SSRF or exfiltrate.
- **Non-blocking DB smoke test** — On boot the server fires a Supabase reachability check with a 5-second timeout, then starts listening regardless. A warning is logged if Supabase is unreachable, but the app still serves.
- **Audit log** — Every AI call (real or stub) writes a row to `ai_analysis`.
- **Request observability** — Every request gets a UUID and a structured `morgan` log line including origin and actor.

## Development scripts

```bash
npm start        # production-style: node server/index.js
npm run dev      # auto-reload on file changes: node --watch server/index.js
npm run audit    # npm audit --audit-level=high
```

## Security

See [SECURITY.md](SECURITY.md) for the full threat model, the v0.2.0 patch ledger, residual risks, and the operator checklist before exposing the server beyond localhost.

## License

MIT. See [LICENSE](LICENSE) if you add one — feel free to use this as a starting point for internal tooling.

## Roadmap

This is a single-user POC. Natural next steps before production use:

- Multi-tenant Supabase Auth + RLS policies scoped to `auth.uid()`
- Per-record (not single-document) storage for incidents and vendor evaluations
- Streaming AI responses (SSE token-by-token from the proxy)
- Supabase Realtime in place of the Express SSE channel
- Y.js co-editing for the long-form textareas
- Webhook outbound on incident creation (Slack / Teams)
- Server-side PDF queue with caching
- Structured-output mode (function calling) for stronger prompt-injection resistance
