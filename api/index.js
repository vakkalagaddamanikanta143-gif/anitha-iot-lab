// Single Vercel serverless function. No npm packages needed.
const crypto = require('crypto');
const store = require('../lib/store');

const SECRET = () => process.env.SESSION_SECRET;
const b64 = s => Buffer.from(s).toString('base64url');
const sign = data => crypto.createHmac('sha256', SECRET()).update(data).digest('base64url');
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const token = p => { const body = b64(JSON.stringify({ ...p, exp: Date.now() + 12 * 3600e3 })); return body + '.' + sign(body); };
function verify(t) {
  const [body, mac] = String(t || '').split('.');
  if (!body || !mac || !same(mac, sign(body))) return null;
  const p = JSON.parse(Buffer.from(body, 'base64url').toString());
  return p.exp > Date.now() ? p : null;
}
const hash = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
const credentials = pw => { const salt = crypto.randomBytes(16).toString('hex'); return { salt, pw: hash(pw, salt) }; };
const matches = (account, pw) => !!account && same(hash(String(pw || '').slice(0, 100), account.salt), account.pw);

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const must = (ok, msg, status = 400) => { if (!ok) throw new Fail(status, msg); };
const clean = (v, max = 60) => String(v ?? '').trim().slice(0, max);
const batchId = v => { const b = clean(v, 20).toUpperCase(); must(/^[A-Z0-9_-]{2,20}$/.test(b), 'Batch number: 2-20 letters, digits, - or _.'); return b; };
const json = s => (s ? JSON.parse(s) : null);

const userName = v => { const u = clean(v, 20).toLowerCase(); must(/^[a-z][a-z0-9_-]{2,19}$/.test(u), 'Username: 3-20 letters, digits, - or _, starting with a letter.'); return u; };

// Checked on every request, so deleting or blocking an account takes effect at once.
async function current(t) {
  if (!t || t.role === 'admin') return t;
  const team = t.role === 'team';
  const account = json(await store.hget(team ? 'teams' : 'judges', team ? t.batch : t.username));
  if (!account || account.status !== 'approved' || account.created !== t.c) return null;
  return team ? t : { ...t, name: account.name };
}
const isStaff = user => user?.role === 'admin' || user?.role === 'judge';
const adminOnly = user => must(user?.role === 'admin', 'Admin login required.', 401);
function target(body) {
  must(body.type === 'team' || body.type === 'judge', 'Unknown account type.');
  return body.type === 'team' ? { key: 'teams', id: batchId(body.id) } : { key: 'judges', id: userName(body.id) };
}

async function visibleTeam(user, batch) {
  const team = json(await store.hget('teams', batch));
  must(team && (user.role === 'admin' || team.status === 'approved'), 'Team not found.', 404);
}

async function throttle(key, max) {
  const n = await store.incr('rl:' + key, 600);
  must(n <= max, 'Too many attempts. Wait 10 minutes.', 429);
}

function cleanDesign(d) {
  must(d && Array.isArray(d.parts) && Array.isArray(d.wires), 'Invalid design.');
  must(d.parts.length <= 60 && d.wires.length <= 200, 'Design is too large.');
  const colour = /^(red|green|blue|yellow|orange|white|pink|purple|black|brown|grey)$/;
  const id = /^[a-z0-9]{1,20}$/i, pin = /^[a-z0-9]{1,20}\.[A-Za-z0-9+\-]{1,8}$/i;
  return {
    ...(['90', '45', 'straight', 'curved'].includes(d.wireStyle) && { wireStyle: d.wireStyle }),
    parts: d.parts.map(p => { must(id.test(p.id) && id.test(p.type), 'Invalid component.');
      return { id: p.id, type: p.type, x: Math.round(+p.x) || 0, y: Math.round(+p.y) || 0, ...(colour.test(p.color) && { color: p.color }),
        ...([5, 6, 9, 12].includes(p.volts) && { volts: p.volts }) }; }),
    wires: d.wires.map(w => { must(Array.isArray(w) && w.length >= 2 && w.length <= 3 && pin.test(w[0]) && pin.test(w[1]), 'Invalid wire.');
      return colour.test(w[2]) ? [w[0], w[1], w[2]] : [w[0], w[1]]; }),
  };
}

// Internet requests from a running sketch. Only these services can be reached.
const IOT_PATHS = {
  thingspeak: /^\/(update(\.json)?|channels\/\d{1,12}\/(feeds(\/last)?|fields\/[1-8](\/last)?)(\.(json|txt|csv))?)$/,
  blynk: /^\/external\/api\/(update|get|batch\/update|logEvent|isHardwareConnected)$/,
};
function iotTarget(raw) {
  let url;
  try { url = new URL(String(raw).slice(0, 1500)); } catch { throw new Fail(400, 'Invalid address.'); }
  const service = url.hostname === 'api.thingspeak.com' ? 'thingspeak' : /^([a-z0-9]{2,6}\.)?blynk\.cloud$/.test(url.hostname) ? 'blynk' : null;
  must(service && /^https?:$/.test(url.protocol) && !url.port && !url.username && !url.password, 'The lab can send only to ThingSpeak and Blynk.');
  must(IOT_PATHS[service].test(url.pathname), 'This ThingSpeak or Blynk address is not supported.');
  return `https://${url.hostname}${url.pathname}${url.search}`;
}

const routes = {
  async register({ body, ip }) {
    await throttle('reg:' + ip, 200);   // a whole college lab can share one IP
    const batch = batchId(body.batch), lead = clean(body.lead), room = clean(body.room, 20), pw = String(body.password || '');
    must(lead && room, 'Team lead name and room number are required.');
    must(pw.length >= 6 && pw.length <= 100, 'Password must be at least 6 characters.');
    if (process.env.EVENT_CODE) must(same(clean(body.eventCode), process.env.EVENT_CODE), 'Wrong event code. Ask the organiser.', 403);
    const team = { batch, lead, room, college: clean(body.college, 80), members: clean(body.members, 200), ...credentials(pw), status: 'pending', created: Date.now() };
    must(await store.hsetnx('teams', batch, JSON.stringify(team)), 'This batch number is already registered.', 409);
    return { pending: true };
  },
  async login({ body, ip }) {
    const batch = batchId(body.batch);
    await throttle(`login:${ip}:${batch}`, 15);
    const team = json(await store.hget('teams', batch));
    must(matches(team, body.password), 'Wrong batch number or password.', 401);
    must(team.status === 'approved', 'Your account is waiting for admin approval.', 403);
    return { token: token({ role: 'team', batch, c: team.created }), role: 'team', batch, lead: team.lead, room: team.room };
  },
  async judgeRegister({ body, ip }) {
    await throttle('jreg:' + ip, 30);
    const username = userName(body.username), name = clean(body.name, 40), pw = String(body.password || '');
    must(name, 'Enter your full name.');
    must(pw.length >= 8 && pw.length <= 100, 'Password must be at least 8 characters.');
    const judge = { username, name, ...credentials(pw), status: 'pending', created: Date.now() };
    must(await store.hsetnx('judges', username, JSON.stringify(judge)), 'This username is already taken.', 409);
    return { pending: true };
  },
  async judgeLogin({ body, ip }) {
    const username = userName(body.username);
    await throttle(`jlogin:${ip}:${username}`, 15);
    const judge = json(await store.hget('judges', username));
    must(matches(judge, body.password), 'Wrong username or password.', 401);
    must(judge.status === 'approved', 'Your judge account is waiting for admin approval.', 403);
    return { token: token({ role: 'judge', username, name: judge.name, c: judge.created }), role: 'judge', name: judge.name, id: 'judge:' + username };
  },
  async staff({ body, ip }) {
    await throttle('staff:' + ip, 15);
    must(process.env.ADMIN_PASSWORD && same(String(body.password || ''), process.env.ADMIN_PASSWORD), 'Wrong password.', 401);
    return { token: token({ role: 'admin', name: 'Admin' }), role: 'admin', name: 'Admin', id: 'admin' };
  },
  async iot({ user, body }) {
    must(user?.role === 'team', 'Login as a team to send data.', 401);
    const url = iotTarget(body.url), post = body.method === 'POST';
    await throttle('iot:' + user.batch, 1500);
    const type = body.type === 'application/json' ? 'application/json' : 'application/x-www-form-urlencoded';
    try {
      const r = await fetch(url, { method: post ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(8000),
        ...(post && { headers: { 'Content-Type': type }, body: String(body.body || '').slice(0, 2000) }) });
      return { code: r.status, body: (await r.text()).slice(0, 4000) };
    } catch { return { code: -1, body: 'The service did not answer. Try again.' }; }
  },
  async projects({ user }) {
    must(user?.role === 'team', 'Login as a team.', 401);
    const all = await store.hgetall('projects:' + user.batch);
    return { projects: Object.values(all).map(json), locked: !!(await store.hget('settings', 'locked')) };
  },
  async save({ user, body }) {
    must(user?.role === 'team', 'Login as a team.', 401);
    must(!(await store.hget('settings', 'locked')), 'Submissions are closed by the organiser.', 423);
    const pid = clean(body.projectId, 30);
    must(/^[a-z0-9_-]{1,30}$/i.test(pid), 'Invalid project.');
    const code = String(body.code || '');
    must(Buffer.byteLength(code) <= 1000000, 'Code is too large (1 MB maximum).');
    const design = cleanDesign(body.design);
    const submit = !!body.submit;
    if (submit) {
      must(design.parts.length && design.wires.length, 'Wire your hardware before submitting.');
      must(code.trim() && clean(body.fileName, 80), 'Upload your .ino code before submitting.');
      must(body.simPassed === true, 'Run a successful simulation before submitting.');
    }
    const existing = await store.hgetall('projects:' + user.batch);
    must(existing[pid] || Object.keys(existing).length < 40, 'Project limit reached.');
    const project = { projectId: pid, title: clean(body.title, 80) || pid, design, code, fileName: clean(body.fileName, 80),
      status: submit ? 'submitted' : 'draft', simPassed: body.simPassed === true, serial: String(body.serial || '').slice(-1500), updated: Date.now() };
    await store.hset('projects:' + user.batch, pid, JSON.stringify(project));
    return { project };
  },
  async overview({ user }) {
    must(isStaff(user), 'Judge or admin login required.', 401);
    const admin = user.role === 'admin';
    const [teams, reviews] = await Promise.all([store.hgetall('teams'), store.hgetall('reviews')]);
    const strip = ({ salt, pw, ...rest }) => rest;
    const list = await Promise.all(Object.values(teams).map(json).filter(t => admin || t.status === 'approved').map(async t => ({
      ...strip(t),
      projects: Object.values(await store.hgetall('projects:' + t.batch)).map(json).map(({ design, code, serial, ...p }) => p),
    })));
    const judges = admin ? Object.values(await store.hgetall('judges')).map(s => strip(json(s))) : [];
    return { teams: list, judges, reviews: Object.fromEntries(Object.entries(reviews).map(([k, v]) => [k, json(v)])), locked: !!(await store.hget('settings', 'locked')) };
  },
  async approve({ user, body }) {
    adminOnly(user);
    const { key, id } = target(body), account = json(await store.hget(key, id));
    must(account, 'Account not found.', 404);
    account.status = body.approved ? 'approved' : 'pending';
    await store.hset(key, id, JSON.stringify(account));
    return { ok: true };
  },
  async remove({ user, body }) {
    adminOnly(user);
    const { key, id } = target(body);
    must(await store.hget(key, id), 'Account not found.', 404);
    await store.hdel(key, id);      // first, so the account cannot save anything else
    const reviews = await store.hgetall('reviews');
    if (key === 'teams') {
      for (const pid of Object.keys(await store.hgetall('projects:' + id))) await store.hdel('projects:' + id, pid);
      for (const field of Object.keys(reviews)) if (field.startsWith(id + '|')) await store.hdel('reviews', field);
    } else {
      for (const [field, value] of Object.entries(reviews)) {
        const all = json(value);
        if (!all['judge:' + id]) continue;
        delete all['judge:' + id];
        await store.hset('reviews', field, JSON.stringify(all));
      }
    }
    return { ok: true };
  },
  async project({ user, body }) {
    must(isStaff(user), 'Judge login required.', 401);
    const batch = batchId(body.batch);
    await visibleTeam(user, batch);
    const project = json(await store.hget('projects:' + batch, clean(body.projectId, 30)));
    must(project, 'Project not found.', 404);
    return { project };
  },
  async review({ user, body }) {
    must(isStaff(user), 'Judge login required.', 401);
    const batch = batchId(body.batch), pid = clean(body.projectId, 30);
    await visibleTeam(user, batch);
    must(await store.hget('projects:' + batch, pid), 'Project not found.', 404);
    const mark = v => Math.min(25, Math.max(0, Math.round(+v) || 0));
    const scores = [0, 1, 2, 3].map(i => mark(body.scores?.[i]));
    const field = `${batch}|${pid}`;
    const all = json(await store.hget('reviews', field)) || {};
    all[user.role === 'admin' ? 'admin' : 'judge:' + user.username] = { name: user.name, scores, total: scores.reduce((a, b) => a + b, 0), remarks: clean(body.remarks, 500), at: Date.now() };
    await store.hset('reviews', field, JSON.stringify(all));
    return { review: all };
  },
  async lock({ user, body }) {
    must(user?.role === 'admin', 'Admin only.', 403);
    if (body.locked) await store.hset('settings', 'locked', '1'); else await store.hdel('settings', 'locked');
    return { locked: !!body.locked };
  },
  async reset({ user, body }) {
    adminOnly(user);
    const { key, id } = target(body), account = json(await store.hget(key, id));
    must(account, 'Account not found.', 404);
    const pw = String(body.password || ''), min = key === 'teams' ? 6 : 8;
    must(pw.length >= min && pw.length <= 100, `Password must be at least ${min} characters.`);
    account.pw = hash(pw, account.salt);
    await store.hset(key, id, JSON.stringify(account));
    return { ok: true };
  },
};

module.exports = async (req, res) => {
  const reply = (status, data) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };
  try {
    must(req.method === 'POST', 'Use POST.', 405);
    must(SECRET() && SECRET().length >= 16, 'Server setup incomplete: set SESSION_SECRET (16+ characters).', 500);
    let body = req.body;
    if (body === undefined) { let raw = ''; for await (const c of req) { raw += c; must(raw.length < 4000000, 'Request too large.', 413); } body = raw ? JSON.parse(raw) : {}; }
    else if (typeof body === 'string') body = JSON.parse(body);
    must(body && typeof body === 'object', 'Invalid request.');
    const action = String(body.action || '');
    must(Object.prototype.hasOwnProperty.call(routes, action), 'Unknown action.', 404);
    const user = await current(verify((req.headers.authorization || '').replace(/^Bearer /, '')));
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    reply(200, await routes[action]({ body, user, ip }));
  } catch (e) {
    if (e instanceof Fail) return reply(e.status, { error: e.message });
    if (e instanceof SyntaxError) return reply(400, { error: 'Invalid request.' });
    console.error(e);
    reply(500, { error: e.message.startsWith('Database') ? e.message : 'Server error. Try again.' });
  }
};
