// Storage: Upstash Redis (REST) on Vercel; a local JSON file when running `npm run dev`.
const fs = require('fs');
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

async function redis(...cmd) {
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(cmd) });
  const data = await r.json();
  if (!r.ok || data.error) throw new Error('Database error: ' + (data.error || r.status));
  return data.result;
}

const remote = {
  hget: (k, f) => redis('HGET', k, f),
  hset: (k, f, v) => redis('HSET', k, f, v),
  hsetnx: async (k, f, v) => (await redis('HSETNX', k, f, v)) === 1,
  hdel: (k, f) => redis('HDEL', k, f),
  hgetall: async k => { const a = (await redis('HGETALL', k)) || []; const o = {}; for (let i = 0; i < a.length; i += 2) o[a[i]] = a[i + 1]; return o; },
  incr: async (k, ttl) => { const n = await redis('INCR', k); if (n === 1) await redis('EXPIRE', k, ttl); return n; },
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

const missing = () => { throw new Error('Database not connected: add Upstash Redis in Vercel > Storage, then redeploy.'); };
module.exports = URL_ && TOKEN ? remote : process.env.VERCEL ? new Proxy({}, { get: () => async () => missing() }) : local;
