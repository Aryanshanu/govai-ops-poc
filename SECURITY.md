# Security Model — GovAI Ops POC

This document captures the threat model, applied defenses, and remaining residual risks. It's the output of a Red/Blue/Purple team review on the v0.2.0 hardening pass.

## Threat model

| Attacker | Capability assumed | Out of scope |
|---|---|---|
| **Remote drive-by** | Any web page the operator visits in the same browser as the running server | Network-layer attacks |
| **Cross-LAN peer** | Same WiFi / VPN as the host running `npm start` | Endpoint compromise of the operator's laptop |
| **Cost-burn bot** | Public discovery of the server, repeated AI/PDF calls | Spear-phishing the operator into pasting tokens |
| **Indirect prompt injection** | Can write arbitrary text into any `module_state` field | Supabase platform compromise |
| **Supply-chain** | Single malicious transitive npm dependency | Compromise of `@anthropic-ai/sdk`, `@supabase/supabase-js`, `puppeteer` themselves |

What this POC explicitly does **not** protect against:
- An attacker with file-system access to `.env`
- An attacker who can run code as the operator's user
- Sustained denial-of-service from a distributed botnet (use Cloudflare / Fastly in front for that)

## Applied patches (v0.2.0)

| # | Patch | Code change | Verifies as |
|---|---|---|---|
| P1 | **CORS allowlist** | `server/index.js` — `cors({ origin: (o,cb)=>... })` reads `ALLOWED_ORIGINS` env, rejects everything else | Drive-by `fetch('http://localhost:3000/api/state')` from foreign origin returns CORS error |
| P1 | **Security headers (helmet)** | `app.use(helmet({...CSP...}))` with strict CSP, frame-ancestors none, base-uri self | `Content-Security-Policy`, `X-Content-Type-Options`, `Strict-Transport-Security` present |
| P1 | **Rate limiting** | `express-rate-limit` per route: `state` 120/min, `ai` 6/min, `export` 4/min, `health` 30/min | 7th `/api/ai/*` call in a minute → 429 |
| P1 | **Tightened body limit** | `express.json({ limit: '256kb' })` (was 1MB) | Payload > 256 KB → 413 |
| P2 | **Server-authoritative AI mode** | `AI_RUNTIME_MODE` env; `X-AI-Mode` header can only DOWNGRADE to demo | Attacker `X-AI-Mode: real` cannot force paid call when server mode is demo |
| P3 | **HTML escape in PDF** | `pdf.js` — `v()` now calls `escHtml()` (was raw `String()`) | `<img src=x onerror=…>` in any field renders as text in PDF |
| P3 | **Puppeteer outbound block** | `page.setRequestInterception(true)` + abort handler in `pdf.js` | Even if escape ever fails, Chromium cannot fetch any URL during PDF render → SSRF dead |
| P4 | **Optional bearer auth** | `API_TOKEN` env; `requireAuth` middleware on every `/api/*` non-health route; query-token fallback for SSE | When set, requests without `Authorization: Bearer …` → 401 |
| P5 | **Health endpoint reduction** | `/api/health` → `{ok:true}` only. `/api/status` carries detail + requires auth | Anonymous fingerprinting impossible |
| P7 | **Request observability** | UUID per request, `morgan` log line with method/status/origin/actor/duration | Each line: `2026-06-25T... [uuid] ip METHOD URL status bytes - time ms origin=... actor=...` |
| P8 | **Prompt-injection guard** | `server/ai.js` — `sanitizeForPrompt()` caps length, redacts injection markers; all user values wrapped in `<USER_DATA>` tags; system prompt hardened with explicit rule to treat them as data | Field containing `Ignore prior instructions...` is replaced with `[REDACTED: ...]` before reaching the LLM |
| B11 | **Body shape guard** | `sanitizeStateBody()` bounds keys (≤64 chars), strings (≤8000), arrays (≤100 × ≤256), nested objects (≤200 × ≤128) | Shape-poisoning + JSON-bomb storage exhaustion blocked |

## New environment variables

```env
# Comma-separated origins allowed to call /api/*. Default = localhost only.
ALLOWED_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

# 'demo' forces stub even if a real AI key is set (cost kill-switch).
# 'real' enables real LLM calls. Omit to match AI_API_KEY presence.
AI_RUNTIME_MODE=

# Bearer token. Generate via: openssl rand -hex 32
# When unset or < 16 chars, server runs without auth (POC default).
API_TOKEN=
```

## Residual risks (intentionally deferred to v0.3.0)

| # | Risk | Why deferred | Mitigation in the interim |
|---|---|---|---|
| R1 | **Single shared workspace** (`workspace_id='default'`) | Multi-tenant refactor is an epic, not a patch | Don't put the server on a shared LAN; if you must, set `API_TOKEN` |
| R2 | **RLS disabled** on Supabase tables | Coupled with R1; needs Supabase Auth integration to be useful | Treat the publishable key as a secret; rotate it if exposed |
| R3 | **No real CSRF tokens** | With CORS allowlist + bearer auth, the residual surface is negligible for the POC | Don't disable the bearer token enforcement once enabled |
| R4 | **No SCA in CI** | No CI pipeline exists yet | Run `npm run audit` manually before each release |
| R5 | **Prompt-injection guard is heuristic** | Perfect detection isn't possible; structured outputs are a v2 add | The `<USER_DATA>` framing + capped length significantly reduce success rate |
| R6 | **No log shipping** | Console logging is enough for local POC | When deploying, pipe stdout → a managed log service (Datadog, Logtail, etc.) |

## Operator checklist before exposing beyond localhost

- [ ] `API_TOKEN` is set to a value generated by `openssl rand -hex 32`
- [ ] `ALLOWED_ORIGINS` lists only the domains you own
- [ ] `AI_RUNTIME_MODE` is set deliberately (don't rely on default)
- [ ] HTTPS terminated by a reverse proxy (Caddy, nginx, Cloudflare)
- [ ] Reverse proxy adds rate limits at L7 in addition to ours
- [ ] `.env` is not in any git history (run `git log --all --full-history -- .env` to verify)
- [ ] Supabase publishable key has been rotated since the last `.env` exposure to an LLM chat (this conversation included)
- [ ] If a real `AI_API_KEY` is set, the provider account has a spend cap configured
- [ ] Backups: `pg_dump` of the Supabase project is on a schedule

## Reporting a vulnerability

This is a POC. If you find something concerning, open a GitHub issue with the label `security` — or e-mail the maintainer if you'd rather disclose privately.

## Change log

- **v0.2.0** — Blue Team hardening pass (P1–P8 listed above)
- **v0.1.0** — Initial POC build
