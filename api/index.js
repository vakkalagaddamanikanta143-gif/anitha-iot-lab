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

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const must = (ok, msg, status = 400) => { if (!ok) throw new Fail(status, msg); };
const clean = (v, max = 60) => String(v ?? '').trim().slice(0, max);
const batchId = v => { const b = clean(v, 20).toUpperCase(); must(/^[A-Z0-9_-]{2,20}$/.test(b), 'Batch number: 2-20 letters, digits, - or _.'); return b; };
const json = s => (s ? JSON.parse(s) : null);

async function throttle(key, max) {
  const n = await store.incr('rl:' + key, 600);
  must(n <= max, 'Too many attempts. Wait 10 minutes.', 429);
}

function cleanDesign(d) {
  must(d && Array.isArray(d.parts) && Array.isArray(d.wires), 'Invalid design.');
  must(d.parts.length <= 60 && d.wires.length <= 200, 'Design is too large.');
  const id = /^[a-z0-9]{1,20}$/i, pin = /^[a-z0-9]{1,20}\.[A-Za-z0-9+\-]{1,8}$/i;
  return {
    parts: d.parts.map(p => { must(id.test(p.id) && id.test(p.type), 'Invalid component.');
      return { id: p.id, type: p.type, x: Math.round(+p.x) || 0, y: Math.round(+p.y) || 0 }; }),
    wires: d.wires.map(w => { must(Array.isArray(w) && w.length === 2 && w.every(k => pin.test(k)), 'Invalid wire.'); return [w[0], w[1]]; }),
  };
}

const routes = {
  async register({ body, ip }) {
    await throttle('reg:' + ip, 200);   // a whole college lab can share one IP
    const batch = batchId(body.batch), lead = clean(body.lead), room = clean(body.room, 20), pw = String(body.password || '');
    must(lead && room, 'Team lead name and room number are required.');
    must(pw.length >= 6 && pw.length <= 100, 'Password must be at least 6 characters.');
    if (process.env.EVENT_CODE) must(same(clean(body.eventCode), process.env.EVENT_CODE), 'Wrong event code. Ask the organiser.', 403);
    const salt = crypto.randomBytes(16).toString('hex');
    const team = { batch, lead, room, college: clean(body.college, 80), members: clean(body.members, 200), salt, pw: hash(pw, salt), created: Date.now() };
    must(await store.hsetnx('teams', batch, JSON.stringify(team)), 'This batch number is already registered.', 409);
    return { token: token({ role: 'team', batch }), role: 'team', batch, lead, room };
  },
  async login({ body, ip }) {
    const batch = batchId(body.batch);
    await throttle(`login:${ip}:${batch}`, 15);
    const team = json(await store.hget('teams', batch));
    must(team && same(hash(String(body.password || '').slice(0, 100), team.salt), team.pw), 'Wrong batch number or password.', 401);
    return { token: token({ role: 'team', batch }), role: 'team', batch, lead: team.lead, room: team.room };
  },
  async staff({ body, ip }) {
    await throttle('staff:' + ip, 40);
    const pw = String(body.password || '');
    const role = process.env.ADMIN_PASSWORD && same(pw, process.env.ADMIN_PASSWORD) ? 'admin'
      : process.env.JUDGE_PASSWORD && same(pw, process.env.JUDGE_PASSWORD) ? 'judge' : null;
    must(role, 'Wrong password.', 401);
    const name = clean(body.name, 40);
    must(name, 'Enter your name.');
    return { token: token({ role, name }), role, name };
  },
  async projects({ user }) {
    must(user?.role === 'team', 'Login as a team.', 401);
    const all = await store.hgetall('projects:' + user.batch);
    return { projects: Object.values(all).map(json), locked: !!(await store.hget('settings', 'locked')) };
  },
  async save({ user, body }) {
    must(user?.role === 'team', 'Login as a team.', 401);
    must(json(await store.hget('teams', user.batch)), 'Account no longer exists.', 401);
    must(!(await store.hget('settings', 'locked')), 'Submissions are closed by the organiser.', 423);
    const pid = clean(body.projectId, 30);
    must(/^[a-z0-9_-]{1,30}$/i.test(pid), 'Invalid project.');
    const code = String(body.code || '');
    must(code.length <= 30000, 'Code is too long (30,000 characters maximum).');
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
    must(user?.role === 'admin' || user?.role === 'judge', 'Judge login required.', 401);
    const [teams, reviews] = await Promise.all([store.hgetall('teams'), store.hgetall('reviews')]);
    const list = await Promise.all(Object.values(teams).map(async s => {
      const { salt, pw, ...team } = json(s);
      const projects = Object.values(await store.hgetall('projects:' + team.batch)).map(json)
        .map(({ design, code, serial, ...p }) => p);
      return { ...team, projects };
    }));
    return { teams: list, reviews: Object.fromEntries(Object.entries(reviews).map(([k, v]) => [k, json(v)])), locked: !!(await store.hget('settings', 'locked')) };
  },
  async project({ user, body }) {
    must(user?.role === 'admin' || user?.role === 'judge', 'Judge login required.', 401);
    const project = json(await store.hget('projects:' + batchId(body.batch), clean(body.projectId, 30)));
    must(project, 'Project not found.', 404);
    return { project };
  },
  async review({ user, body }) {
    must(user?.role === 'admin' || user?.role === 'judge', 'Judge login required.', 401);
    const batch = batchId(body.batch), pid = clean(body.projectId, 30);
    must(await store.hget('projects:' + batch, pid), 'Project not found.', 404);
    const mark = v => Math.min(25, Math.max(0, Math.round(+v) || 0));
    const scores = [0, 1, 2, 3].map(i => mark(body.scores?.[i]));
    const field = `${batch}|${pid}`;
    const all = json(await store.hget('reviews', field)) || {};
    all[user.name] = { scores, total: scores.reduce((a, b) => a + b, 0), remarks: clean(body.remarks, 500), at: Date.now() };
    await store.hset('reviews', field, JSON.stringify(all));
    return { review: all };
  },
  async lock({ user, body }) {
    must(user?.role === 'admin', 'Admin only.', 403);
    if (body.locked) await store.hset('settings', 'locked', '1'); else await store.hdel('settings', 'locked');
    return { locked: !!body.locked };
  },
  async reset({ user, body }) {
    must(user?.role === 'admin', 'Admin only.', 403);
    const batch = batchId(body.batch), team = json(await store.hget('teams', batch));
    must(team, 'Team not found.', 404);
    const pw = String(body.password || '');
    must(pw.length >= 6, 'Password must be at least 6 characters.');
    team.pw = hash(pw, team.salt);
    await store.hset('teams', batch, JSON.stringify(team));
    return { ok: true };
  },
};

module.exports = async (req, res) => {
  const reply = (status, data) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(data)); };
  try {
    must(req.method === 'POST', 'Use POST.', 405);
    must(SECRET() && SECRET().length >= 16, 'Server setup incomplete: set SESSION_SECRET (16+ characters).', 500);
    let body = req.body;
    if (body === undefined) { let raw = ''; for await (const c of req) { raw += c; must(raw.length < 200000, 'Request too large.', 413); } body = raw ? JSON.parse(raw) : {}; }
    else if (typeof body === 'string') body = JSON.parse(body);
    must(body && typeof body === 'object', 'Invalid request.');
    const action = String(body.action || '');
    must(Object.prototype.hasOwnProperty.call(routes, action), 'Unknown action.', 404);
    const user = verify((req.headers.authorization || '').replace(/^Bearer /, ''));
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    reply(200, await routes[action]({ body, user, ip }));
  } catch (e) {
    if (e instanceof Fail) return reply(e.status, { error: e.message });
    if (e instanceof SyntaxError) return reply(400, { error: 'Invalid request.' });
    console.error(e);
    reply(500, { error: e.message.startsWith('Database') ? e.message : 'Server error. Try again.' });
  }
};
