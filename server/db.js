// Dual-mode persistence layer.
//   - If real Supabase credentials are set in .env, we talk to Postgres.
//   - Otherwise we fall back to an in-memory store (DEMO MODE) so the UI is
//     fully usable without external setup. Data resets on server restart.

const DEFAULT_WORKSPACE = 'default';
const VALID_MODULES = new Set([
  'inventory', 'risk', 'mitigation', 'metrics',
  'incident', 'crisis', 'vendor'
]);

function isPlaceholder(v) {
  if (!v) return true;
  const s = String(v).trim();
  if (s === '') return true;
  if (/^REPLACE_ME/i.test(s)) return true;
  if (/^(your|change|placeholder|todo|example)/i.test(s)) return true;
  return false;
}

const SUPABASE_URL = process.env.SUPABASE_URL;
// Accept any of the common Supabase key env var names. Prefer the secret /
// service_role key (bypasses RLS) if present; fall back to the publishable /
// anon key. NOTE: the publishable/anon key only works if RLS is disabled on
// our tables (see supabase/migrations/0001_init.sql — the migration runs
// "alter table ... disable row level security" for that reason).
const SUPABASE_KEY =
  pickKey(process.env.SUPABASE_SERVICE_ROLE_KEY) ||
  pickKey(process.env.SUPABASE_SECRET_KEY) ||
  pickKey(process.env.SUPABASE_PUBLISHABLE_KEY) ||
  pickKey(process.env.SUPABASE_ANON_KEY) ||
  pickKey(process.env.SUPABASE_KEY) ||
  '';
const KEY_KIND =
  !isPlaceholder(process.env.SUPABASE_SERVICE_ROLE_KEY) || !isPlaceholder(process.env.SUPABASE_SECRET_KEY) ? 'secret'
  : !isPlaceholder(process.env.SUPABASE_PUBLISHABLE_KEY) || !isPlaceholder(process.env.SUPABASE_ANON_KEY) ? 'publishable'
  : 'none';
const USE_SUPABASE = !isPlaceholder(SUPABASE_URL) && !isPlaceholder(SUPABASE_KEY);
const MODE = USE_SUPABASE ? 'supabase' : 'memory';

function pickKey(v) { return isPlaceholder(v) ? null : v; }

function assertModule(m) {
  if (!VALID_MODULES.has(m)) {
    const err = new Error('Unknown module: ' + m);
    err.status = 400;
    throw err;
  }
}

// IN-MEMORY BACKEND -----------------------------------------------------------

const mem = { state: new Map(), ai: [], aiSeq: 0 };

const memBackend = {
  async getAllState(workspaceId = DEFAULT_WORKSPACE) {
    const out = {};
    for (const m of VALID_MODULES) out[m] = { data: {}, updated_at: null };
    for (const m of VALID_MODULES) {
      const row = mem.state.get(workspaceId + ':' + m);
      if (row) out[m] = { data: row.data, updated_at: row.updated_at };
    }
    return out;
  },
  async getState(module, workspaceId = DEFAULT_WORKSPACE) {
    assertModule(module);
    return mem.state.get(workspaceId + ':' + module) || { data: {}, updated_at: null };
  },
  async putState(module, data, workspaceId = DEFAULT_WORKSPACE) {
    assertModule(module);
    if (typeof data !== 'object' || data === null) {
      const err = new Error('Body must be a JSON object'); err.status = 400; throw err;
    }
    const now = new Date().toISOString();
    mem.state.set(workspaceId + ':' + module, { data, updated_at: now });
    return { data, updated_at: now };
  },
  async logAiAnalysis({ module, prompt, response, model }, workspaceId = DEFAULT_WORKSPACE) {
    assertModule(module);
    const row = {
      id: ++mem.aiSeq, workspace_id: workspaceId, module,
      prompt, response, model, created_at: new Date().toISOString(),
    };
    mem.ai.push(row);
    return row.id;
  },
  async getAiHistory(module, limit = 20, workspaceId = DEFAULT_WORKSPACE) {
    assertModule(module);
    return mem.ai
      .filter(r => r.workspace_id === workspaceId && r.module === module)
      .slice(-limit).reverse();
  },
  async getLatestAi(module, workspaceId = DEFAULT_WORKSPACE) {
    assertModule(module);
    for (let i = mem.ai.length - 1; i >= 0; i--) {
      const r = mem.ai[i];
      if (r.workspace_id === workspaceId && r.module === module) {
        return { id: r.id, response: r.response, model: r.model, created_at: r.created_at };
      }
    }
    return null;
  },
  async smokeTest() {},
};

// SUPABASE BACKEND ------------------------------------------------------------

function makeSupabaseBackend() {
  const { createClient } = require('@supabase/supabase-js');
  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    db: { schema: 'public' },
  });
  const wrap = e => { const err = new Error(e.message || 'Supabase error'); err.status = 500; err.cause = e; return err; };

  return {
    async getAllState(workspaceId = DEFAULT_WORKSPACE) {
      const { data, error } = await supabase.from('module_state')
        .select('module, data, updated_at').eq('workspace_id', workspaceId);
      if (error) throw wrap(error);
      const out = {};
      for (const m of VALID_MODULES) out[m] = { data: {}, updated_at: null };
      for (const r of data || []) out[r.module] = { data: r.data || {}, updated_at: r.updated_at };
      return out;
    },
    async getState(module, workspaceId = DEFAULT_WORKSPACE) {
      assertModule(module);
      const { data, error } = await supabase.from('module_state')
        .select('data, updated_at').eq('workspace_id', workspaceId).eq('module', module).maybeSingle();
      if (error) throw wrap(error);
      return data || { data: {}, updated_at: null };
    },
    async putState(module, data, workspaceId = DEFAULT_WORKSPACE) {
      assertModule(module);
      if (typeof data !== 'object' || data === null) {
        const err = new Error('Body must be a JSON object'); err.status = 400; throw err;
      }
      const now = new Date().toISOString();
      const { error } = await supabase.from('module_state')
        .upsert({ workspace_id: workspaceId, module, data, updated_at: now },
                { onConflict: 'workspace_id,module' });
      if (error) throw wrap(error);
      return { data, updated_at: now };
    },
    async logAiAnalysis({ module, prompt, response, model }, workspaceId = DEFAULT_WORKSPACE) {
      assertModule(module);
      const { data, error } = await supabase.from('ai_analysis')
        .insert({ workspace_id: workspaceId, module, prompt, response, model })
        .select('id').single();
      if (error) throw wrap(error);
      return data.id;
    },
    async getAiHistory(module, limit = 20, workspaceId = DEFAULT_WORKSPACE) {
      assertModule(module);
      const { data, error } = await supabase.from('ai_analysis')
        .select('id, module, prompt, response, model, created_at')
        .eq('workspace_id', workspaceId).eq('module', module)
        .order('created_at', { ascending: false }).limit(limit);
      if (error) throw wrap(error);
      return data || [];
    },
    async getLatestAi(module, workspaceId = DEFAULT_WORKSPACE) {
      assertModule(module);
      const { data, error } = await supabase.from('ai_analysis')
        .select('id, response, model, created_at')
        .eq('workspace_id', workspaceId).eq('module', module)
        .order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (error) throw wrap(error);
      return data || null;
    },
    async smokeTest() {
      const { error } = await supabase.from('workspace').select('id').limit(1);
      if (error) {
        throw new Error('Cannot reach Supabase tables: ' + error.message +
          '. Did you run supabase/migrations/0001_init.sql in the SQL Editor?');
      }
    },
  };
}

const backend = USE_SUPABASE ? makeSupabaseBackend() : memBackend;

module.exports = {
  MODE,
  KEY_KIND,
  DEFAULT_WORKSPACE,
  VALID_MODULES: [...VALID_MODULES],
  assertModule,
  isPlaceholder,
  getAllState:   (...a) => backend.getAllState(...a),
  getState:      (...a) => backend.getState(...a),
  putState:      (...a) => backend.putState(...a),
  logAiAnalysis: (...a) => backend.logAiAnalysis(...a),
  getAiHistory:  (...a) => backend.getAiHistory(...a),
  getLatestAi:   (...a) => backend.getLatestAi(...a),
  smokeTest:     (...a) => backend.smokeTest(...a),
};
