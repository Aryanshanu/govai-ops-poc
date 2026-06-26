# Getting Started — From Zero to Running

A complete walkthrough for someone who has never used Node.js, Git, Supabase, or an AI API. By the end of this guide you'll have the GovAI Ops platform running on your laptop, persisting to a real database in the cloud, and (optionally) calling a real LLM for governance recommendations.

**Estimated time:** 15 minutes for demo mode, 25 minutes including Supabase and an LLM key.

If anything in this guide doesn't match what you see on your screen, jump to the [Troubleshooting](#troubleshooting) section at the bottom.

---

## Table of contents

1. [What is this app, in plain English](#1-what-is-this-app-in-plain-english)
2. [What you'll be able to do at the end](#2-what-youll-be-able-to-do-at-the-end)
3. [Prerequisites — install Node.js and Git](#3-prerequisites)
4. [Step 1 — Get the code](#step-1--get-the-code)
5. [Step 2 — Install dependencies](#step-2--install-dependencies)
6. [Step 3 — First run (demo mode)](#step-3--first-run-demo-mode)
7. [Step 4 — Set up Supabase for real data persistence](#step-4--set-up-supabase-free)
8. [Step 5 — Plug Supabase into your `.env`](#step-5--plug-supabase-into-your-env)
9. [Step 6 — (Optional) Add a real AI key](#step-6--optional-add-a-real-ai-key)
10. [Step 7 — Walk through filling in your first system](#step-7--walk-through-your-first-ai-system)
11. [Step 8 — Export the governance report](#step-8--export-the-governance-report)
12. [Troubleshooting](#troubleshooting)
13. [Glossary — quick definitions](#glossary)
14. [Where to go next](#where-to-go-next)

---

## 1. What is this app, in plain English

GovAI Ops helps a company keep track of its AI systems and stay out of trouble. You answer a series of structured questions for each AI system (what it does, who uses it, what could go wrong), score the risks, plan controls to reduce them, and produce a PDF report you can hand to compliance or the board.

The optional ✨ "AI" button on each module sends what you've typed to a large language model (LLM) and asks it to spot risks you may have missed and suggest next steps — like having a junior governance analyst review your work.

Nothing leaves your laptop unless you explicitly configure a database and an LLM provider. Even then, the LLM API key stays on the server — it never touches your browser.

## 2. What you'll be able to do at the end

- Open the app at `http://localhost:3000` on your laptop
- Type into seven governance modules; everything auto-saves
- See a Demo/Real toggle in the top-right that lets you preview the AI flow without spending API credits
- Have all your work backed up to a free Supabase database in the cloud
- Download a polished PDF governance report
- Optionally have a real LLM (Claude / GPT / Llama / Gemini / DeepSeek / local Ollama / etc.) write the recommendations

---

## 3. Prerequisites

You need two free programs installed before you start. If you already have them, skip to [Step 1](#step-1--get-the-code).

### 3a. Install Node.js (version 20 or newer)

Node.js is the runtime that runs the server.

1. Go to <https://nodejs.org/en/download> and download the **LTS** installer for your operating system (Windows / macOS / Linux).
2. Run the installer. Accept all defaults. (On Windows, leave "Automatically install the necessary tools" checked.)
3. Open a terminal:
   - **Windows:** Press `Windows key`, type `PowerShell`, press Enter.
   - **macOS:** Press `Cmd+Space`, type `Terminal`, press Enter.
   - **Linux:** Use your distribution's terminal app.
4. Type this and press Enter:
   ```
   node --version
   ```
   You should see something like `v20.10.0` or higher. If you see "command not found", close the terminal and reopen it, then try again. If still not working, restart your computer.

### 3b. Install Git (only if you'll clone the repo)

You can skip this and download a ZIP instead — see Step 1.

1. Go to <https://git-scm.com/downloads> and install for your OS.
2. Open a fresh terminal and run:
   ```
   git --version
   ```
   You should see something like `git version 2.43.0`.

That's it for prerequisites. No database to install, no compiler, no Docker. The app is intentionally self-contained.

---

## Step 1 — Get the code

You have two options. Pick whichever feels easier.

### Option A — Download as a ZIP (no Git required)

1. Go to the GitHub repo page in your browser.
2. Click the green **Code** button → **Download ZIP**.
3. Unzip it to a folder you'll remember, e.g. `C:\Users\YourName\Projects\govai-ops-poc` (Windows) or `~/Projects/govai-ops-poc` (macOS / Linux).

### Option B — Clone with Git

In your terminal:
```bash
cd ~/Projects                                # or wherever you want it
git clone https://github.com/<user>/govai-ops-poc.git
cd govai-ops-poc
```

After either option, **`cd` into the project folder** in your terminal. From this point on, every command assumes you're in that folder.

---

## Step 2 — Install dependencies

Inside the project folder, run:

```bash
npm install
```

This downloads everything the server needs into a `node_modules/` folder (about 300 MB — it's normal). First run takes 1–3 minutes depending on your internet.

You'll see a lot of console output. If the last line is something like `added 247 packages in 1m`, you're done. Warnings about deprecated packages are fine — ignore them.

> **Note on Puppeteer:** one of the packages, Puppeteer, will eventually want to download a copy of Chromium (~170 MB) so the server can render PDF reports. It only does this the first time you click "Export PDF" — not during `npm install`. Don't be alarmed.

---

## Step 3 — First run (demo mode)

The repo ships with a `.env` file that uses placeholder values. With those placeholders the app boots in **demo mode**: data is stored in your computer's RAM (forgets everything when you stop the server), and the AI buttons return polite stub responses instead of calling a real LLM. Everything else works.

Run:

```bash
npm start
```

You should see a banner like this:

```
┌──────────────────────────────────────────────────────────┐
│  GovAI Ops POC — http://localhost:3000                   │
│  DB: memory                    AI: stub                  │
└──────────────────────────────────────────────────────────┘

 ℹ  Supabase not configured — using in-memory store. Data resets on restart.
 ℹ  No AI key configured — ✨ AI buttons will return stub responses.
```

Open your browser to <http://localhost:3000>. You'll see the GovAI Ops dashboard. Click around the seven modules in the sidebar — type into a few fields. The bottom-left "Saved ✓" timestamp confirms saves are working.

Don't worry that data is in RAM right now — you'll move it to Supabase in the next step. To stop the server at any time press `Ctrl+C` in the terminal.

---

## Step 4 — Set up Supabase (free)

Supabase gives you a hosted PostgreSQL database for free. You don't need to know SQL — the app comes with a one-shot migration script.

### 4a. Create a Supabase account

1. Go to <https://supabase.com> and click **Start your project**.
2. Sign up with GitHub or email. It's free.

### 4b. Create a new project

1. After signing in, click **New project**.
2. Pick or create an organisation (any name).
3. Fill in:
   - **Project name:** anything, e.g. `govai-ops`
   - **Database password:** click the dice icon to generate a strong one, then **save it somewhere** (you may need it later)
   - **Region:** the one closest to you
4. Click **Create new project**. Wait ~60 seconds while it spins up.

### 4c. Run the schema migration

1. On the left sidebar of your Supabase project, click the **SQL Editor** icon (looks like `</>`).
2. Click **New query** (top-right of that page).
3. In your code editor on your computer, open the file `supabase/migrations/0001_init.sql`. Select all (`Ctrl+A`), copy (`Ctrl+C`).
4. Back in the Supabase SQL Editor, paste (`Ctrl+V`).
5. Click the green **Run** button (or press `Ctrl+Enter`).
6. You should see "Success. No rows returned." That's correct — the script just creates tables, doesn't read any.

### 4d. Grab your project URL and API key

1. In the Supabase sidebar click the **gear icon** (Project Settings) at the bottom.
2. Click **API** in the settings menu.
3. You'll see two important values:
   - **Project URL** — looks like `https://abcd1234.supabase.co`
   - Under **Project API keys**, the one that says **`anon` `public`** (or in newer dashboards, **Publishable key** starting with `sb_publishable_...`)
4. Keep this tab open — you'll paste these into `.env` in the next step.

> **What is "anon / publishable"?** It's a key that's safe to expose publicly. It can only do what you've allowed via Row Level Security policies. Since this POC is single-user and runs RLS in "off" mode (the migration handled that), the publishable key is enough.

---

## Step 5 — Plug Supabase into your `.env`

1. Stop the server if it's running (`Ctrl+C` in the terminal).
2. In your project folder, open the `.env` file in any text editor (Notepad on Windows is fine).
3. Find these three lines and edit them:

   ```
   SUPABASE_URL=REPLACE_ME_supabase_project_url
   SUPABASE_PUBLISHABLE_KEY=REPLACE_ME_supabase_publishable_key
   SUPABASE_SERVICE_ROLE_KEY=REPLACE_ME_supabase_service_role_key
   ```

4. Paste your real values from the Supabase API page, replacing the `REPLACE_ME_...` text. The `SUPABASE_URL` should be wrapped in quotes:

   ```
   SUPABASE_URL="https://abcd1234.supabase.co"
   SUPABASE_PUBLISHABLE_KEY="sb_publishable_xxxxxxxxxx"
   SUPABASE_SERVICE_ROLE_KEY=REPLACE_ME_supabase_service_role_key
   ```

   Leave the `SUPABASE_SERVICE_ROLE_KEY` line as-is with `REPLACE_ME_...`. You don't need it for the POC.

5. Save and close the file.
6. Start the server again:

   ```bash
   npm start
   ```

   The banner should now say `DB: supabase (publishable key)` and you should see `✓ Supabase reachable.`

7. Open <http://localhost:3000> in your browser, type something into the System Name field on the Inventory page. The bottom-left status should flip to `Saved ✓ HH:MM:SS`.

To prove it really saved to the cloud: go back to your Supabase dashboard → click the **Table Editor** icon on the left (looks like a grid) → click `module_state`. You'll see a row with `module = inventory` and your typed data inside the `data` column. ✨

---

## Step 6 — (Optional) Add a real AI key

The ✨ AI buttons currently return a short stub message. To get real LLM-generated governance analysis, pick **one** provider below and follow the steps. They all cost money to use after a small free quota, except local Ollama which is 100% free.

Don't sweat the choice — you can swap providers any time by editing `.env`.

### Option 1: OpenAI (cheapest mainstream, very capable)

1. Go to <https://platform.openai.com/signup>, create an account.
2. Add a payment method (~$5 minimum) — most calls cost a fraction of a cent.
3. Go to <https://platform.openai.com/api-keys>, click **Create new secret key**, copy it (starts with `sk-...`).
4. In `.env`, set:
   ```
   AI_PROVIDER=openai
   AI_API_KEY=sk-your-actual-key
   AI_MODEL=gpt-4o-mini
   ```

### Option 2: Anthropic Claude

1. Go to <https://console.anthropic.com>, sign up.
2. Add a payment method.
3. Go to **Settings → API Keys**, create one (starts with `sk-ant-...`).
4. In `.env`:
   ```
   AI_PROVIDER=anthropic
   AI_API_KEY=sk-ant-your-actual-key
   AI_MODEL=claude-sonnet-4-5
   ```

### Option 3: Google Gemini

1. Go to <https://aistudio.google.com/apikey>, sign in with Google.
2. Click **Create API key** (starts with `AIza...`).
3. In `.env`:
   ```
   AI_PROVIDER=google
   AI_API_KEY=AIza-your-actual-key
   AI_MODEL=gemini-1.5-flash
   ```

### Option 4: OpenRouter (one key, 200+ models)

1. Go to <https://openrouter.ai>, sign up.
2. Add credits (~$5 minimum), get an API key (starts with `sk-or-...`).
3. In `.env`:
   ```
   AI_PROVIDER=openai
   AI_BASE_URL=https://openrouter.ai/api/v1
   AI_API_KEY=sk-or-your-actual-key
   AI_MODEL=meta-llama/llama-3.1-70b-instruct
   ```
   Pick any model from <https://openrouter.ai/models>.

### Option 5: Groq (fastest open-source inference, generous free tier)

1. Go to <https://console.groq.com>, sign up free.
2. Create an API key (starts with `gsk_...`).
3. In `.env`:
   ```
   AI_PROVIDER=openai
   AI_BASE_URL=https://api.groq.com/openai/v1
   AI_API_KEY=gsk_your-actual-key
   AI_MODEL=llama-3.3-70b-versatile
   ```

### Option 6: Local Ollama (100% free, runs on your machine)

1. Download and install Ollama from <https://ollama.com/download>.
2. Open a separate terminal and run:
   ```
   ollama pull llama3.1
   ```
   (Downloads a ~5 GB model. Only needs to happen once.)
3. Make sure Ollama is running (`ollama serve` or just launch the Ollama app).
4. In `.env`:
   ```
   AI_PROVIDER=openai
   AI_BASE_URL=http://localhost:11434/v1
   AI_API_KEY=ollama
   AI_MODEL=llama3.1
   ```

### After choosing any option

1. Save `.env`.
2. Restart the server: `Ctrl+C`, then `npm start`. The banner should now say something like `AI: openai:gpt-4o-mini`.
3. Refresh <http://localhost:3000>. The Demo/Real toggle in the top-right now has Real enabled.
4. Click ⚡ Real on the toggle. Now ✨ buttons will hit your chosen LLM.

---

## Step 7 — Walk through your first AI system

Let's do an end-to-end pass. Pretend you're a governance lead at a hospital evaluating a clinical transcription AI.

### 7a. Document the system (Inventory)

1. Click **📋 AI Inventory** in the sidebar.
2. Fill in:
   - **System Name:** MedTranscribe AI
   - **What does this system do?** Converts patient–physician conversations into structured clinical notes
   - **System Owner / Team:** Clinical Informatics Team
   - **Deployment Status:** Pilot
   - **Acquisition Type:** Third-party vendor service
   - **Vendor Name:** Nuance Communications
   - **Input Data Types:** Audio recordings, patient demographics
   - **Output / What it produces:** Structured clinical notes, billing codes
   - **Who uses this system?** 15 physicians in our cardiology unit
   - **Does it make decisions about people?** Yes — influences human decisions
3. Check the boxes that apply:
   - ☑ Processes personal/sensitive data
   - ☑ Regulatory requirements apply (GDPR, EU AI Act, HIPAA)
   - ☑ Errors or bias could cause harm
4. Click the purple **✨ AI — Generate System Summary & Risk Flag** button. Wait ~10 seconds. You'll get a structured AI analysis (real one if Real toggle is on, stub if Demo).

### 7b. Score the risks

1. Click **🎯 Risk Assessment** in the sidebar.
2. Fill in:
   - **System Name:** MedTranscribe AI
   - **What decision is this AI making? Who is affected?** Generates clinical notes that influence diagnosis and treatment for hospitalised patients.
3. For each of the four risk dimensions, briefly describe the risk and set Likelihood × Impact (1 = Low, 2 = Medium, 3 = High):
   - **Technical:** Hallucinated medical terms → L=2, I=3
   - **Compliance:** PHI may leak via training feedback → L=2, I=3
   - **Business:** Reputational risk if errors reach patients → L=2, I=2
   - **Ethical:** Bias against accents or speech impairments → L=2, I=3
4. The big blue "Overall Risk" card updates live. You should land around `21 — Critical Risk`.
5. Click **✨ AI Full Analysis** for an LLM-generated deployment recommendation.
6. Scroll down — pick **⚠️ Approve with conditions** under Deployment Recommendation.

### 7c. Plan mitigations

1. Click **🛡 Risk Mitigation**.
2. Fill in something like:
   - **System Name:** MedTranscribe AI
   - **Risk Being Mitigated:** Hallucinated clinical content reaching patient records
   - **Risk Score:** 9 — Critical
   - **Technical Controls description:** Set confidence threshold ≥ 0.85; require physician review for outputs below threshold
   - **Owner:** Dr. Singh (CMIO)
   - **Due Date:** 3 months from today
3. Click **✨ AI — Suggest Additional Mitigations & Gaps**.

### 7d. Log an incident (practice)

1. Click **🚨 Incident Log**.
2. Click the **🔒 Data / Privacy** card.
3. Fill in:
   - **AI System Involved:** MedTranscribe AI
   - **Severity:** Medium
   - **What happened?** Routine audit found PHI snippets in non-production debug logs
   - **Immediate actions taken:** Logs purged, vendor notified, DPO informed
4. Click **✨ AI — Classify, Score & Recommend Next Steps**.

### 7e. Draft crisis comms

1. Click **📢 Crisis Comms**.
2. **What happened?** type the same plain-language summary.
3. Click **⚖️ Regulators** in the audience picker.
4. Click **✨ AI — Draft Crisis Communication**.

### 7f. Evaluate the vendor

1. Click **🏢 Vendor Evaluation**.
2. Fill in vendor details.
3. Go through the 31-point checklist. Click once for ✅ Met, twice for 🚩 Gap, three times to clear.
4. Click **✨ AI — Analyze Gaps & Draft Vendor Questions**.

---

## Step 8 — Export the governance report

In the top-right of the app:

- **⬇ Export JSON** — downloads a single JSON file containing every field you've filled in. Useful for backups and for re-importing into another tool.
- **📄 Export PDF** — generates a print-ready governance report covering all five major sections (inventory, risk, mitigation, metrics, vendor). The first PDF export takes ~30 seconds because Puppeteer is downloading Chromium; subsequent exports take 2–3 seconds.

Open the PDF — that's your hand-off to compliance, your board, or your auditor.

---

## Troubleshooting

### "node is not recognized" / "command not found"

Node didn't install or your terminal needs a restart. Close all terminal windows, reopen, and try `node --version` again. On Windows you may need to restart your computer.

### `npm install` fails with permission errors

Don't use `sudo`. Instead make sure Node was installed under your user account (not system-wide via `apt` or `brew install --system`). Re-install from <https://nodejs.org>.

### Server says `DB smoke test failed`

Your `.env` has Supabase URL/key set but they don't match a real project, OR you forgot to run the SQL migration. Re-check the URL, paste the key fresh (no spaces), and confirm `Step 4c` completed with "Success. No rows returned."

### Save failed: `row-level security policy`

The migration didn't disable RLS on your tables. In the Supabase SQL Editor, run:
```sql
alter table public.workspace    disable row level security;
alter table public.module_state disable row level security;
alter table public.ai_analysis  disable row level security;
```

### `✨ AI` button shows "AI Call Failed"

Open the terminal where the server is running and look at the last error. Most common causes:
- Invalid API key — re-copy it
- No credits on the provider's account
- `AI_MODEL` is misspelled or doesn't exist on that provider

If the toggle in the top-right is on **Demo**, switch it to **Real**.

### Port 3000 is already in use

Another app is using it. Either close that app, or change `PORT=3001` in `.env` and restart.

### I committed `.env` to Git by accident

If your `.env` contains real secrets (not just placeholders), immediately:
1. Rotate the keys in Supabase (Settings → API → "Reset" the key) and in your LLM provider's dashboard
2. Remove `.env` from Git history: `git rm --cached .env`, then commit
3. Confirm `.gitignore` contains `.env`

### CORS error: "origin not allowed"

You added a custom port or a domain that isn't `localhost:3000`. Edit `.env`:
```
ALLOWED_ORIGINS=http://localhost:3000,http://yourdomain.example.com
```
Restart the server.

### 401 Unauthorized on every request

`API_TOKEN` is set in `.env` and the browser doesn't have it. Either:
- Remove `API_TOKEN` from `.env` (POC default — no auth)
- Or refresh the page; you'll be prompted once, then the token is held in `sessionStorage` for the rest of the tab session

### 429 Too Many Requests

You're hitting the per-route rate limits (state 120/min, AI 6/min, exports 4/min). Wait 60 seconds or restart the server.

### ✨ AI button returns stub even though I set a real key

Check the boot banner — it shows the active `AI_RUNTIME_MODE`. If it says `demo`, the server is forcing stub regardless of the key. Either remove `AI_RUNTIME_MODE` from `.env` to let it auto-detect, or set `AI_RUNTIME_MODE=real` explicitly.

### Browser shows empty fields after a refresh

The page loads form fields after fetching state from Supabase — a slow connection can show empty values for ~3 seconds. Wait until the bottom-left status reads `Loaded ✓ HH:MM:SS`.

### PDF download is actually a `.json`-shaped file

The server is running an older version of the code. Restart it: `Ctrl+C`, then `npm start`.

---

## Glossary

| Term | Plain English |
|---|---|
| **.env** | A plain text file holding configuration secrets (URLs, keys). Lives next to your code but is *never* checked into Git. |
| **Node.js** | The runtime that runs JavaScript on the server (outside the browser). |
| **npm** | Node's package manager — fetches the libraries this project depends on. Comes bundled with Node. |
| **API key** | A long random string that proves to an external service (Supabase, OpenAI, etc.) that the request is from you and your account. Treat like a password. |
| **Supabase** | A hosted PostgreSQL database with a friendly web dashboard. Used here so your governance data survives across browser/computer restarts. |
| **PostgreSQL / Postgres** | An open-source relational database. Supabase wraps it. |
| **RLS (Row Level Security)** | Postgres feature that decides which rows a given user can see/edit. This POC disables it because we don't have user accounts; you re-enable it before going multi-user. |
| **Publishable key / anon key** | A Supabase key that's safe to expose to browsers — its powers are limited by RLS. |
| **Service role key / secret key** | A Supabase key that bypasses RLS. Server-only, never put this in browser code. |
| **LLM (Large Language Model)** | The AI that generates the recommendations. Examples: GPT-4, Claude, Llama, Gemini. |
| **Provider** | The company that hosts the LLM. OpenAI, Anthropic, Google, etc. Or local with Ollama. |
| **Puppeteer** | A library that runs a headless Chrome browser to render HTML into PDF. |
| **SSE (Server-Sent Events)** | A one-way live channel from server to browser. Used here so two tabs of the app stay in sync. |
| **REST API** | The pattern of using HTTP routes (GET, POST, PUT) to read and write resources. The Express server in this project speaks REST. |
| **Express** | A small framework that handles HTTP requests in Node. |
| **Demo mode** | When `.env` keys are still placeholders, or the toggle in the UI is set to Demo. AI returns stub responses; useful for showing the flow without spending credits. |

---

## Where to go next

Once you're comfortable:

- **Technical reference:** See [README.md](README.md) for the full API surface, database schema, architecture notes, and roadmap.
- **Daily use:** Each AI system gets its own pass through the seven modules. Re-export the PDF at the end of every review.
- **Multi-user / production:** Add Supabase Auth, re-enable RLS on the three tables, write policies scoped to `auth.uid()`, switch the server to the service_role key.
- **Self-hosting:** This is a simple Node app. Deploy to Railway, Render, Fly.io, or any VPS. Set the same `.env` vars in your host's dashboard.
- **Customising:** The form fields are defined directly in `public/index.html`. Add a new field by adding the input, then adding its `id` to the matching `MODULE_FIELDS[module]` array in the same file.
- **Reading the code:** Start at `server/index.js` (the Express routes) and follow the `require` chain into `db.js`, `ai.js`, `pdf.js`, `sse.js`. Total backend is under 700 lines.

If you get stuck on something not covered here, open an issue on the repo with:
1. What you were trying to do
2. The exact command / button you pressed
3. The error message (copied from terminal or browser dev tools, F12 → Console)
4. Your OS and Node version (`node --version`)

Good luck. 🎯
