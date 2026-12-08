// Account approval and deletion rules, using a temporary local database.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const file = path.join(os.tmpdir(), `lab-test-${process.pid}.json`);
for (const k of ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'EVENT_CODE', 'VERCEL']) delete process.env[k];
Object.assign(process.env, { LOCAL_DB: file, SESSION_SECRET: 'test-secret-1234567890', ADMIN_PASSWORD: 'adm-pass-test' });
const api = require('../api/index.js');
const call = (body, token) => new Promise(done => {
  const res = { setHeader() {}, end(s) { done({ status: this.statusCode, ...JSON.parse(s) }); } };
  api({ method: 'POST', body, headers: token ? { authorization: 'Bearer ' + token } : {}, socket: {} }, res);
});
const ok = async (body, token) => { const r = await call(body, token); assert.strictEqual(r.status, 200, `${body.action}: ${r.error}`); return r; };
const status = async (code, body, token) => assert.strictEqual((await call(body, token)).status, code, body.action);

(async () => {
  const team = { action: 'register', batch: 'a1', lead: 'L', room: '1', password: 'secret1' };
  const teamLogin = { action: 'login', batch: 'A1', password: 'secret1' };
  const judge = { action: 'judgeRegister', name: 'Judge One', username: 'judge1', password: 'password-1' };
  const judgeLogin = { action: 'judgeLogin', username: 'judge1', password: 'password-1' };
  assert((await ok(team)).pending); assert((await ok(judge)).pending);
  await status(403, teamLogin); await status(403, judgeLogin);

  const admin = (await ok({ action: 'staff', password: 'adm-pass-test' })).token;
  await ok({ action: 'approve', type: 'team', id: 'A1', approved: true }, admin);
  await ok({ action: 'approve', type: 'judge', id: 'judge1', approved: true }, admin);
  const t = (await ok(teamLogin)).token, j = (await ok(judgeLogin)).token;
  for (const action of ['approve', 'remove', 'reset']) for (const who of [t, j, undefined]) await status(401, { action, type: 'team', id: 'A1', password: 'newpass12' }, who);

  const save = { action: 'save', projectId: 'blink', title: 'B', code: 'x', fileName: 'a.ino', simPassed: true, submit: true,
    design: { parts: [{ id: 'p1', type: 'uno' }], wires: [['p1.D13', 'p1.GND']] } };
  await ok(save, t);
  await ok({ action: 'review', batch: 'A1', projectId: 'blink', scores: [10, 10, 10, 10] }, j);
  const view = await ok({ action: 'overview' }, j);
  assert.strictEqual(view.judges.length, 0); assert(!view.teams[0].pw && !view.teams[0].salt);

  await ok({ action: 'approve', type: 'team', id: 'A1', approved: false }, admin);
  await status(401, { action: 'projects' }, t);
  await status(404, { action: 'project', batch: 'A1', projectId: 'blink' }, j);
  await status(404, { action: 'review', batch: 'A1', projectId: 'blink', scores: [1, 1, 1, 1] }, j);
  await ok({ action: 'approve', type: 'team', id: 'A1', approved: true }, admin);
  await ok({ action: 'approve', type: 'judge', id: 'judge1', approved: false }, admin);
  await status(401, { action: 'overview' }, j);                       // blocked at once
  await ok({ action: 'remove', type: 'judge', id: 'judge1' }, admin);
  assert.deepStrictEqual((await ok({ action: 'overview' }, admin)).reviews['A1|blink'], {});

  await ok({ action: 'remove', type: 'team', id: 'A1' }, admin);
  await status(401, save, t);
  const after = await ok({ action: 'overview' }, admin);
  assert.strictEqual(after.teams.length, 0); assert.deepStrictEqual(after.reviews, {});
  await ok(team); await ok({ action: 'approve', type: 'team', id: 'A1', approved: true }, admin);
  await status(401, { action: 'projects' }, t);                       // old login cannot reach the new account
  assert.strictEqual((await ok({ action: 'projects' }, (await ok(teamLogin)).token)).projects.length, 0);
  fs.rmSync(file, { force: true });
  console.log('PASS approval, blocking and deletion rules');
})().catch(e => { fs.rmSync(file, { force: true }); console.error(e); process.exit(1); });
