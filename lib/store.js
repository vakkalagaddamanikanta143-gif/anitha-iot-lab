// Storage: Supabase (REST API) on Vercel; a local JSON file when running `npm run dev`.
// The secret key is used only here, on the server. It is never sent to the browser.
const fs = require('fs');
const BASE = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const KEY = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
const PAGE = 1000;

function wrongKey() {
  if (KEY.startsWith('sb_publishable_')) return true;
  if (!KEY.startsWith('eyJ')) return false;
  try { return JSON.parse(Buffer.from(KEY.split('.')[1], 'base64url')).role !== 'service_role'; } catch { return true; }
}

async function supa(path, { method = 'GET', body, prefer } = {}) {
  if (wrongKey()) throw new Error('Database key is wrong: SUPABASE_SECRET_KEY holds the public key. Use the sb_secret_ key, then redeploy.');
  const headers = { apikey: KEY, 'Content-Type': 'application/json' };
  if (KEY.startsWith('eyJ')) headers.Authorization = 'Bearer ' + KEY;   // only the older JWT-style key
  if (prefer) headers.Prefer = prefer;
  let r, text;
  try {
    r = await fetch(`${BASE}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
    text = await r.text();
  } catch { throw new Error('Database unreachable: check SUPABASE_URL and that the Supabase project is not paused.'); }
  if (!r.ok) {
    console.error('Supabase', r.status, text);
    if (/permission denied/i.test(text)) throw new Error('Database permission missing: run all of supabase-setup.sql in the Supabase SQL Editor.');
    if (r.status === 401 || r.status === 403) throw new Error('Database rejected the key: copy the sb_secret_ key from the same project as SUPABASE_URL, then redeploy.');
    if (r.status === 404) throw new Error('Database tables not found: run supabase-setup.sql in the Supabase SQL Editor.');
    throw new Error('Database error ' + r.status + '. See the Vercel logs.');
  }
  return text ? JSON.parse(text) : null;
}

const eq = (k, f) => `k=eq.${encodeURIComponent(k)}` + (f === undefined ? '' : `&f=eq.${encodeURIComponent(f)}`);
const insert = (k, f, v, prefer) => supa('lab_store?on_conflict=k,f', { method: 'POST', body: { k, f, v }, prefer });

const remote = {
  hget: async (k, f) => (await supa(`lab_store?${eq(k, f)}&select=v`))[0]?.v ?? null,
  hset: (k, f, v) => insert(k, f, v, 'resolution=merge-duplicates,return=minimal'),
  hsetnx: async (k, f, v) => (await insert(k, f, v, 'resolution=ignore-duplicates,return=representation')).length === 1,
  hdel: (k, f) => supa(`lab_store?${eq(k, f)}`, { method: 'DELETE' }),
  hgetall: async k => {
    const out = {};
    for (let offset = 0; ; offset += PAGE) {
      const rows = await supa(`lab_store?${eq(k)}&select=f,v&order=f&limit=${PAGE}&offset=${offset}`);
      for (const row of rows) out[row.f] = row.v;
      if (rows.length < PAGE) return out;
    }
  },
  incr: (k, ttl) => supa('rpc/lab_incr', { method: 'POST', body: { p_key: k, p_ttl: ttl } }),
};

const FILE = process.env.LOCAL_DB || '.localdb.json';
const load = () => { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return {}; } };
const save = d => fs.writeFileSync(FILE, JSON.stringify(d));
const counters = new Map();
const local = {
  hget: async (k, f) => load()[k]?.[f] ?? null,
  hset: async (k, f, v) => { const d = load(); (d[k] ||= {})[f] = v; save(d); },
  hsetnx: async (k, f, v) => { const d = load(); if (d[k]?.[f] !== undefined) return false; (d[k] ||= {})[f] = v; save(d); return true; },
  hdel: async (k, f) => { const d = load(); if (d[k]) delete d[k][f]; save(d); },
  hgetall: async k => load()[k] || {},
  incr: async (k, ttl) => { const c = counters.get(k); const now = Date.now(); const n = c && c.until > now ? c : { n: 0, until: now + ttl * 1000 }; n.n++; counters.set(k, n); return n.n; },
};

const missing = () => { throw new Error('Database not connected: set SUPABASE_URL and SUPABASE_SECRET_KEY in Vercel, then redeploy.'); };
module.exports = BASE && KEY ? remote : process.env.VERCEL ? new Proxy({}, { get: () => async () => missing() }) : local;
