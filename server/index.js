// GovAI Ops POC — hardened Express server (Blue Team patches P1, P2, P5, P7).
// - CORS allowlist (was wildcard)
// - helmet for security headers + CSP
// - per-endpoint rate limits
// - server-authoritative AI runtime mode (X-AI-Mode can only DOWNGRADE)
// - request UUIDs + structured logging
// - optional bearer-token auth (enabled when API_TOKEN is set in .env)

require('dotenv').config();

const path = require('path');
const { randomUUID } = require('crypto');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const morgan = require('morgan');

const dbApi = require('./db');
const sse = require('./sse');
const ai = require('./ai');
const pdf = require('./pdf');

const app = express();
const PORT = parseInt(process.env.PORT || '3000', 10);

// --- Configuration ----------------------------------------------------------

const ALLOWED_ORIGINS = (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://127.0.0.1:3000')
  .split(',').map(s => s.trim()).filter(Boolean);

// AI_RUNTIME_MODE: 'demo' forces stub on the server even if a real key is set.
// 'real' enables real LLM calls. Unset = match key presence (legacy behavior).
const SERVER_MODE_DEFAULT = ai.HAS_REAL_KEY ? 'real' : 'demo';
const SERVER_AI_MODE = (process.env.AI_RUNTIME_MODE || SERVER_MODE_DEFAULT).toLowerCase();

const API_TOKEN = process.env.API_TOKEN || '';      // empty = no auth (POC default)
const REQUIRE_AUTH = API_TOKEN.length >= 16;        // only enforce if token looks real

// --- Hardening middleware ---------------------------------------------------

app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'", "'unsafe-inline'"],
      styleSrc:   ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      fontSrc:    ["'self'", 'https://fonts.gstatic.com'],
      imgSrc:     ["'self'", 'data:'],
      connectSrc: ["'self'"],
      frameAncestors: ["'none'"],
      objectSrc:  ["'none'"],
      baseUri:    ["'self'"],
    },
  },
  crossOriginEmbedderPolicy: false,
}));

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);                          // server-to-server / curl
    if (ALLOWED_ORIGINS.includes(origin)) return cb(null, true);
    return cb(new Error('CORS: origin not allowed: ' + origin));
  },
  credentials: false,
  methods: ['GET', 'PUT', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Client-Id', 'X-AI-Mode'],
  maxAge: 300,
}));

app.use(express.json({ limit: '256kb' }));

// Request UUID + structured logging
app.use((req, _res, next) => { req.id = randomUUID(); next(); });
morgan.token('id', req => req.id);
morgan.token('origin', req => req.get('Origin') || '-');
morgan.token('actor', req => req.get('X-Client-Id') || '-');
app.use(morgan(':date[iso] [:id] :remote-addr :method :url :status :res[content-length] - :response-time ms origin=:origin actor=:actor'));

// Rate limiters — generous enough for legit single-user use, tight enough to kill bots
const stateLimiter  = rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false });
const aiLimiter     = rateLimit({ windowMs: 60_000, max: 6,   standardHeaders: true, legacyHeaders: false });
const exportLimiter = rateLimit({ windowMs: 60_000, max: 4,   standardHeaders: true, legacyHeaders: false });
const healthLimiter = rateLimit({ windowMs: 60_000, max: 30,  standardHeaders: true, legacyHeaders: false });

// Optional bearer-token auth. If API_TOKEN is not set or too short, this is a no-op.
function requireAuth(req, res, next) {
  if (!REQUIRE_AUTH) return next();
  const header = req.get('Authorization') || '';
  let got = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  // EventSource cannot set custom headers; allow ?token= fallback for /api/events.
  if (!got && typeof req.query.token === 'string') got = req.query.token;
  if (got !== API_TOKEN) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  next();
}

// Module name allowlist guard (defense-in-depth — also enforced inside dbApi).
function assertModuleParam(req, res, next) {
  try { dbApi.assertModule(req.params.module); next(); }
  catch (e) { res.status(e.status || 400).json({ error: e.message }); }
}

// --- Health (minimal public) + status (authed detail) ----------------------

app.get('/api/health', healthLimiter, (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/status', healthLimiter, requireAuth, (_req, res) => {
  res.json({
    ok: true,
    db: dbApi.MODE,
    db_key: dbApi.KEY_KIND,
    ai: ai.HAS_REAL_KEY ? 'live' : 'stub',
    provider: ai.PROVIDER || null,
    model: ai.MODEL,
    base_url: ai.BASE_URL || null,
    server_mode: SERVER_AI_MODE,
    require_auth: REQUIRE_AUTH,
  });
});

// --- State endpoints --------------------------------------------------------

app.get('/api/state', stateLimiter, requireAuth, async (_req, res, next) => {
  try { res.json(await dbApi.getAllState()); } catch (e) { next(e); }
});

app.get('/api/state/:module', stateLimiter, requireAuth, assertModuleParam, async (req, res, next) => {
  try { res.json(await dbApi.getState(req.params.module)); } catch (e) { next(e); }
});

// Minimal shape guard — bounds string length to limit storage abuse & prompt-injection payload size.
function sanitizeStateBody(body) {
  if (typeof body !== 'object' || body === null) return {};
  const out = {};
  for (const [k, v] of Object.entries(body)) {
    if (typeof k !== 'string' || k.length > 64) continue;
    if (typeof v === 'string') {
      out[k] = v.slice(0, 8000);
    } else if (Array.isArray(v)) {
      out[k] = v.filter(x => typeof x === 'string').map(x => x.slice(0, 256)).slice(0, 100);
    } else if (typeof v === 'object' && v !== null) {
      // tolerate small objects (e.g. vendor checklist), bounded keys/values
      const sub = {};
      let n = 0;
      for (const [sk, sv] of Object.entries(v)) {
        if (++n > 200) break;
        if (typeof sk === 'string' && sk.length <= 128 && (typeof sv === 'string' || sv == null)) {
          sub[sk] = sv == null ? sv : String(sv).slice(0, 128);
        }
      }
      out[k] = sub;
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      out[k] = v;
    }
  }
  return out;
}

app.put('/api/state/:module', stateLimiter, requireAuth, assertModuleParam, async (req, res, next) => {
  try {
    const module = req.params.module;
    const senderId = req.get('X-Client-Id') || null;
    const safe = sanitizeStateBody(req.body);
    const result = await dbApi.putState(module, safe);
    sse.broadcast('state-updated', { module, updated_at: result.updated_at, senderId });
    res.json(result);
  } catch (e) { next(e); }
});

// --- AI endpoints -----------------------------------------------------------

app.post('/api/ai/:module', aiLimiter, requireAuth, assertModuleParam, async (req, res, next) => {
  try {
    const module = req.params.module;
    // Server-authoritative gate: client can only DOWNGRADE to demo, never upgrade.
    const clientWantsDemo = (req.get('X-AI-Mode') || '').toLowerCase() === 'demo';
    const forceStub = SERVER_AI_MODE !== 'real' || clientWantsDemo;
    const result = await ai.runAnalysis(module, { forceStub });
    sse.broadcast('ai-completed', { module, created_at: result.created_at });
    res.json(result);
  } catch (e) { next(e); }
});

app.get('/api/ai/history/:module', stateLimiter, requireAuth, assertModuleParam, async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 10, 100);
    res.json(await dbApi.getAiHistory(req.params.module, limit));
  } catch (e) { next(e); }
});

app.get('/api/ai/latest/:module', stateLimiter, requireAuth, assertModuleParam, async (req, res, next) => {
  try { res.json((await dbApi.getLatestAi(req.params.module)) || null); }
  catch (e) { next(e); }
});

// --- Export endpoints -------------------------------------------------------

app.get('/api/export/json', exportLimiter, requireAuth, async (_req, res, next) => {
  try {
    const snapshot = { generated_at: new Date().toISOString(), state: await dbApi.getAllState() };
    const stamp = new Date().toISOString().slice(0, 10);
    res.type('application/json').attachment('govai-ops-' + stamp + '.json')
       .send(JSON.stringify(snapshot, null, 2));
  } catch (e) { next(e); }
});

app.get('/api/export/pdf', exportLimiter, requireAuth, async (_req, res, next) => {
  try {
    const buf = await pdf.renderPdf();
    const stamp = new Date().toISOString().slice(0, 10);
    res.type('application/pdf').attachment('govai-report-' + stamp + '.pdf').send(buf);
  } catch (e) { next(e); }
});

// --- SSE & static frontend --------------------------------------------------

app.get('/api/events', requireAuth, sse.subscribe);
app.use(express.static(path.join(__dirname, '..', 'public')));

// --- Error handler ----------------------------------------------------------

app.use((err, _req, res, _next) => {
  const status = err.status || 500;
  // Do not leak internals in production; structured log keeps the detail.
  console.error('[' + status + ']', err.message);
  if (err.cause) console.error('  cause:', err.cause);
  res.status(status).json({ error: err.message });
});

// --- Boot -------------------------------------------------------------------

Promise.race([
  dbApi.smokeTest(),
  new Promise((_, rej) => setTimeout(() => rej(new Error('timed out after 5s')), 5000)),
]).then(
  () => { if (dbApi.MODE === 'supabase') console.log('  ✓ Supabase reachable.'); },
  (e) => {
    console.warn('  ⚠  DB smoke test failed:', e.message);
    console.warn('     The server is up anyway. Check SUPABASE_URL and that the migration was applied.');
  }
);

app.listen(PORT, () => {
  console.log('');
  console.log('  ┌──────────────────────────────────────────────────────────┐');
  console.log('  │  GovAI Ops POC — http://localhost:' + String(PORT).padEnd(6) + '                  │');
  const keyTag = dbApi.KEY_KIND && dbApi.KEY_KIND !== 'none' ? ' (' + dbApi.KEY_KIND + ' key)' : '';
  const aiLabel = SERVER_AI_MODE === 'real' && ai.HAS_REAL_KEY ? (ai.PROVIDER + ':' + ai.MODEL) : 'stub';
  console.log('  │  DB: ' + (dbApi.MODE + keyTag).padEnd(26) + ' AI: ' + aiLabel.padEnd(28).slice(0,28) + ' │');
  console.log('  │  Auth: ' + (REQUIRE_AUTH ? 'bearer-token (enforced)' : 'open (no token)        ').padEnd(50) + '│');
  console.log('  └──────────────────────────────────────────────────────────┘');
  console.log('');
  console.log('  ℹ  CORS allowlist: ' + ALLOWED_ORIGINS.join(', '));
  console.log('  ℹ  Server AI mode: ' + SERVER_AI_MODE + ' (override via AI_RUNTIME_MODE in .env)');
  if (!REQUIRE_AUTH) {
    console.log('  ⚠  No API_TOKEN set — anyone with network access can hit /api/*.');
    console.log('     For shared LAN / public deploy: generate one via `openssl rand -hex 32` and set API_TOKEN in .env.');
  }
  console.log('');
});
