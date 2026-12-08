(function () {
'use strict';
const { BOARDS, PARTS, PROJECTS, CATEGORIES, LED_COLORS, WIRE_COLORS } = Catalog;
const MAX_CODE = 1000000;   // 1 MB; the server enforces the same limit
const app = document.getElementById('app');
const SVG = 'http://www.w3.org/2000/svg';
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/* ---------- helpers (all user text goes through textContent, never innerHTML) ---------- */
function make(ns, tag, attrs, kids) {
  const el = ns ? document.createElementNS(ns, tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
const h = (tag, attrs, ...kids) => make(null, tag, attrs, kids);
const s = (tag, attrs, ...kids) => make(SVG, tag, attrs, kids);
let toastTimer;
function toast(m) { const t = document.getElementById('toast'); t.textContent = m; t.className = 'show'; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.className = '', 3500); }
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };
let session = read('session');
if (session && session.role !== 'team' && !session.id) session = null;

async function call(action, data = {}) {
  let r, body;
  try {
    r = await fetch('/api', { method:'POST', headers:{ 'Content-Type':'application/json', ...(session && { Authorization:'Bearer ' + session.token }) }, body:JSON.stringify({ action, ...data }) });
    body = await r.json();
  } catch { throw new Error('Cannot reach the server. Check your internet connection.'); }
  if (!r.ok) {
    if (r.status === 401 && session && !/login|staff/i.test(action)) { setSession(null); location.hash = '#login'; }
    throw new Error(body.error || 'Request failed');
  }
  return body;
}
function setSession(v) { session = v; write('session', v); nav(); }
const isStaff = () => session && session.role !== 'team';

function nav() {
  const page = location.hash.split('/')[0] || '#home';
  const link = (href, label) => h('a', { href, 'aria-current':page === href ? 'page' : null }, label);
  const n = document.getElementById('nav');
  n.replaceChildren(link('#home', 'Home'));
  if (!session) n.append(link('#register', 'Register team'), link('#login', 'Team login'), link('#judgeregister', 'Judge register'), link('#judgelogin', 'Judge login'), link('#staff', 'Admin'));
  else {
    n.append(isStaff() ? link('#judge', session.role === 'admin' ? 'Admin panel' : 'Judge panel') : link('#projects', 'My projects'),
      h('span', { class:'who' }, isStaff() ? `Signed in as ${session.name} (${session.role})` : `Batch ${session.batch}, room ${session.room}`),
      h('button', { onclick:() => { setSession(null); location.hash = '#home'; } }, 'Log out'));
  }
}

/* ---------- pages ---------- */
/* hand-drawn style wiring figure for the home page */
function figure() {
  const t = (x, y, str, o) => s('text', { x, y, 'font-size':13, fill:'#232a63', 'font-family':'Caslon, Georgia, serif', ...o }, str);
  const box = (x, y, w, ht) => s('rect', { x, y, width:w, height:ht, fill:'#fff', stroke:'#232a63', 'stroke-width':1.6 });
  const line = (d, color) => s('path', { d, fill:'none', stroke:color || '#232a63', 'stroke-width':1.6 });
  const dot = (x, y) => s('circle', { cx:x, cy:y, r:3.5, fill:'#232a63' });
  const grid = [];
  for (let x = 20; x < 460; x += 20) grid.push(line(`M${x} 0V320`, '#e3e9f0'));
  for (let y = 20; y < 320; y += 20) grid.push(line(`M0 ${y}H460`, '#e3e9f0'));
  const pins = [['5V', 90], ['D7', 140], ['A0', 190], ['GND', 240]];
  return h('figure', {},
    s('svg', { viewBox:'0 0 460 320', role:'img', 'aria-label':'Wiring diagram: soil sensor and relay connected to an Arduino UNO' }, grid,
      box(170, 50, 120, 220), t(230, 38, 'Arduino UNO', { 'text-anchor':'middle' }),
      pins.filter(p => p[0] !== 'D7').map(([n, y]) => [t(180, y + 4, n), dot(170, y)]),
      pins.filter(p => p[0] !== 'A0').map(([n, y]) => [t(280, y + 4, n, { 'text-anchor':'end' }), dot(290, y)]),
      box(30, 110, 80, 120), t(70, 100, 'Soil sensor', { 'text-anchor':'middle' }),
      line('M110 130H140V90H170', '#b5163a'), line('M110 190H170', '#2f7a4f'), line('M110 210H130V240H170'),
      box(350, 90, 80, 110), t(390, 80, 'Relay', { 'text-anchor':'middle' }),
      line('M290 90H350', '#b5163a'), line('M290 140H350', '#b9801a'), line('M290 240H320V180H350'),
      line('M375 200V250M405 200V250'), s('circle', { cx:390, cy:268, r:24, fill:'#fff', stroke:'#232a63', 'stroke-width':1.6 }), t(390, 273, 'M', { 'text-anchor':'middle' }),
      t(390, 310, 'Water pump', { 'text-anchor':'middle' })),
    h('figcaption', {}, 'A smart irrigation circuit: the soil sensor reports to A0 and pin D7 switches the pump. Supply wiring is simplified.'));
}

function home() {
  const boards = Object.values(BOARDS).map(b => b.name).join(', ');
  const step = (t, d) => h('li', {}, h('h3', {}, t), h('div', {}, d));
  const service = (t, d) => h('div', {}, h('h3', {}, t), h('p', {}, d));
  app.replaceChildren(
    h('div', { class:'wrap hero' },
      h('div', {},
        h('h1', {}, 'IoT Hardware Hackathon'),
        h('p', {}, 'Wire a circuit, upload your Arduino code and watch your project work. Organised by Anitha Technologies & Services, Vijayawada.'),
        h('div', { class:'actions' },
          h('a', { class:'btn primary', href:session ? (isStaff() ? '#judge' : '#projects') : '#register' }, session ? 'Open my workspace' : 'Register your team'),
          !session && h('a', { class:'btn', href:'#login' }, 'Team login'),
          !session && h('a', { class:'btn', href:'#judgeregister' }, 'Register as judge'))),
      figure()),
    h('div', { class:'accred' }, ['MSME', 'National Career Service', 'ISO 9001:2015 Certified', 'Startup India'].map(b => h('span', {}, b))),
    h('div', { class:'wrap' }, h('div', { class:'section', style:'border:0' },
      h('h2', {}, 'How to take part'),
      h('ol', { class:'steps' },
        step('Register your team', 'Enter your batch number, team lead name and room number.'),
        step('Design the hardware', `Choose a board (${boards}), add components and join them pin to pin.`),
        step('Upload your code', 'Add your .ino file. You need it to run and submit.'),
        step('Test and submit', 'Change the sensor readings, check the outputs, then send your project to the judges.')))),
    h('div', { class:'wrap' }, h('div', { class:'section', style:'border:0' },
      h('h2', {}, 'What we do'),
      h('div', { class:'services' },
        service('Technical workshops', 'Hands-on IoT, embedded and software training for engineering students.'),
        service('Hackathons and ideathons', 'Event organisation for colleges and institutions.'),
        service('Academic projects', 'Guidance and development support for student projects.')))));
}

function formPage(title, fields, button, submit) {
  const err = h('div', { class:'error', role:'alert' });
  const btn = h('button', { class:'primary', type:'submit' }, button);
  const inputs = fields.map(([name, label, type, required]) => h('label', {}, label, h('input', { name, type:type || 'text', required, maxlength:200 })));
  app.replaceChildren(h('form', { class:'box', onsubmit:async e => {
    e.preventDefault(); err.textContent = ''; btn.disabled = true;
    try { await submit(Object.fromEntries(new FormData(e.target))); }
    catch (x) { err.textContent = x.message; }
    btn.disabled = false;
  } }, h('h2', {}, title), inputs, err, btn));
}
const enter = (page, action) => async data => { setSession(await call(action, data)); location.hash = page; };
const link = (href, text) => h('p', { style:'text-align:center' }, h('a', { href }, text));
function waiting(who) {
  app.replaceChildren(h('div', { class:'wrap' }, h('h2', {}, 'Waiting for approval'),
    h('p', {}, `Your ${who} account was created. The admin must approve it before you can log in.`),
    h('p', { style:'margin-top:16px' }, h('a', { class:'btn primary', href:who === 'team' ? '#login' : '#judgelogin' }, 'Go to login'))));
}
const register = () => formPage('Register your team', [['batch','Batch number',null,true], ['lead','Team lead name',null,true], ['room','Room number',null,true],
  ['college','College name'], ['members','Team members (comma separated)'], ['password','Create password (6+ characters)','password',true], ['eventCode','Event code (if the organiser gave one)']], 'Create account',
  async data => { await call('register', data); waiting('team'); });
const login = () => formPage('Team login', [['batch','Batch number',null,true], ['password','Password','password',true]], 'Log in', enter('#projects', 'login'));
const judgeLogin = () => { formPage('Judge login', [['username','Username',null,true], ['password','Password','password',true]], 'Log in', enter('#judge', 'judgeLogin'));
  app.append(link('#judgeregister', 'New judge? Request an account')); };
const judgeRegister = () => formPage('Request a judge account', [['name','Full name',null,true], ['username','Choose a username',null,true], ['password','Create password (8+ characters)','password',true]], 'Request account',
  async data => { await call('judgeRegister', data); waiting('judge'); });
const staffLogin = () => formPage('Admin login', [['password','Admin password','password',true]], 'Log in', enter('#judge', 'staff'));

async function projects() {
  app.replaceChildren(h('div', { class:'wrap' }, 'Loading your projects…'));
  const { projects: mine, locked } = await call('projects');
  const saved = new Map(mine.map(p => [p.projectId, p]));
  const row = p => {
    const done = saved.get(p.id);
    return h('li', {},
      h('div', {}, h('h3', {}, p.title), h('p', {}, p.parts.length ? p.parts.map(t => PARTS[t].name).join(', ') : 'Any board and any components')),
      h('span', { class:'tag ' + (done ? done.status : '') }, done ? (done.status === 'submitted' ? 'Submitted' : 'Draft saved') : p.level),
      h('a', { class:'btn', href:'#lab/' + p.id }, done ? 'Continue' : 'Start'));
  };
  const extra = mine.filter(p => p.projectId.startsWith('own-')).map(p => ({ id:p.projectId, title:p.title, level:'Open', parts:[] }));
  app.replaceChildren(h('div', { class:'wrap' },
    h('h2', {}, 'Choose a project'),
    h('p', {}, `Team lead ${session.lead}, batch ${session.batch}. Projects submitted: ${mine.filter(p => p.status === 'submitted').length}.`),
    locked && h('div', { class:'msg bad' }, 'Submissions are closed. You can view and simulate, but not save.'),
    h('p', { style:'margin-top:14px' }, h('button', { class:'primary', onclick:() => { const t = prompt('Name of your new project'); if (!t) return; const id = 'own-' + Date.now().toString(36); write('title:' + id, t.slice(0, 80)); location.hash = '#lab/' + id; } }, 'New custom project')),
    h('ul', { class:'index' }, [...extra, ...PROJECTS].map(row))));
}

/* ---------- lab (used by students, and by judges to review) ---------- */
const COLORS = ['#c0662a','#2563a8','#2f7a4f','#b58a12','#74438a','#13787a','#80533a','#46508f'];
let stopLab = null;

function geometry(part) {
  const board = own(BOARDS, part.type), d = board ? BOARDS[part.type] : PARTS[part.type];
  const pins = {};
  if (d.grid) {
    for (let i = 0; i < 6; i++) { pins['P' + (i+1)] = [40 + i*34, 20, '+']; pins['N' + (i+1)] = [40 + i*34, 38, '-']; }
    for (let c = 0; c < 10; c++) ['t%a','t%b','b%a','b%b'].forEach((n, r) => pins[n.replace('%', c+1)] = [24 + c*23, [64, 80, 104, 120][r], '']);
    return { w:260, h:136, pins, d };
  }
  const L = d.L || [], R = d.R || [], T = d.T || [];
  const scene = !board && !!d.inputs;
  const visual = scene ? Effects.H + 6 : { lcd:78, oled:92 }[d.visual] || 54;
  const w = d.visual === 'lcd' || d.visual === 'oled' ? 232 : board ? 190 : 170;
  const art = d.visual || scene;
  const rows = Math.max(L.length, R.length);
  const pitch = rows > 24 ? 13 : 17;     // very large boards use closer pins
  const top = art ? 30 + visual : 34;
  const hardware = !board && (!R.length || part.type === 'l298n' || part.type === 'resistor') && Art.hardware(() => 1, part.type).length > 0;   // has a picture beside its pins
  const height = Math.max(top + rows * pitch + 8, hardware ? top + 58 : 0, board ? 190 : 0, art ? 30 + visual + 8 : 0);
  L.forEach((p, i) => pins[p] = [0, top + i*pitch, p]);
  R.forEach((p, i) => pins[p] = [w, top + i*pitch, p]);
  T.forEach((p, i) => pins[p] = [45 + i*55, 0, p]);
  return { w, h:height, pins, d, visual, scene, hardware, top };
}

function drawVisual(part, g, v) {
  const mid = g.w / 2, out = [], on = (v.level || 0) > 0;
  const t = (x, y, str, attrs) => s('text', { x, y, 'text-anchor':'middle', ...attrs }, str);
  switch (g.d.visual) {
    case 'supply': out.push(s('rect', { x:mid - 50, y:30, width:100, height:40, rx:6, fill:'#111827', stroke:'#8b929c' }), s('circle', { cx:mid - 38, cy:50, r:5, fill:'#d50000' }), s('circle', { cx:mid + 38, cy:50, r:5, fill:'#222', stroke:'#777' }),
      t(mid, 55, `${part.volts || 12} V DC`, { 'data-volts':part.volts || 12, style:'fill:#7CFC9A;font-size:14px;font-weight:700' })); break;
    case 'led': { const c = LED_COLORS[part.color] || LED_COLORS.red;
      out.push(s('path', { d:`M${mid - 5} 60V76M${mid + 5} 60V72`, stroke:'#c9ced6', 'stroke-width':2.5 }),
        s('path', { d:`M${mid - 12} 60V46a12 14 0 0 1 24 0V60Z`, fill:c, 'data-led':part.color || 'red', opacity:on ? 0.55 + v.level*0.45 : 0.4, style:on ? `filter:drop-shadow(0 0 10px ${c})` : null }),
        s('rect', { x:mid - 15, y:58, width:30, height:5, rx:2, fill:c, opacity:0.8 }), s('path', { d:`M${mid - 6} 55V45a7 8 0 0 1 4-7`, stroke:'#fff', 'stroke-width':2.5, fill:'none', opacity:0.6 })); break; }
    case 'rgb': { const c = v.rgb || [0,0,0], color = c.some(x => x) ? `rgb(${c.map(x => Math.round(x*255))})` : '#cfd6de';
      out.push(s('path', { d:`M${mid - 9} 60V76M${mid - 3} 60V80M${mid + 3} 60V74M${mid + 9} 60V70`, stroke:'#c9ced6', 'stroke-width':2 }),
        s('path', { d:`M${mid - 13} 60V46a13 14 0 0 1 26 0V60Z`, fill:color, style:c.some(x => x) ? `filter:drop-shadow(0 0 10px ${color})` : null })); break; }
    case 'bulb': out.push(s('path', { d:`M${mid - 8} 62C${mid - 8} 55 ${mid - 18} 52 ${mid - 18} 42a18 18 0 0 1 36 0C${mid + 18} 52 ${mid + 8} 55 ${mid + 8} 62Z`, fill:on ? '#ffe45c' : '#cfd6de', stroke:'#8b929c', style:on ? 'filter:drop-shadow(0 0 14px #ffd000)' : null }),
        s('path', { d:`M${mid - 5} 60L${mid - 4} 44l4 5l4-5l1 16`, fill:'none', stroke:on ? '#c2410c' : '#6b7280', 'stroke-width':1.5 }),
        s('rect', { x:mid - 9, y:62, width:18, height:12, rx:2, fill:'#b9c0c9' }), s('path', { d:`M${mid - 9} 66h18M${mid - 9} 70h18`, stroke:'#6b7280' })); break;
    case 'buzzer': out.push(s('circle', { cx:mid, cy:50, r:22, fill:'#15171c', stroke:'#555', 'stroke-width':2 }), s('circle', { cx:mid, cy:50, r:5, fill:'#000', stroke:'#777' }),
      t(mid - 13, 38, '+', { style:'font-size:11px' }), t(g.w - 28, 54, on ? '♪ BEEP' : 'quiet', { style:on ? 'fill:#ffd54f' : null })); break;
    case 'motor': case 'fan': case 'pump': {
      const run = Math.abs(v.level || 0) > 0, kind = g.d.visual;
      const speed = Math.abs(v.level || 0) * (v.volts ? v.volts / 12 : 1);   // more volts, faster fan and pump
      if (v.volts) out.push(t(26, 54, `${v.volts} V`));
      const spin = { class:run ? 'spin' + (v.level < 0 ? ' rev' : '') : null, style:run ? `animation-duration:${(0.35 / speed).toFixed(2)}s;animation-delay:-${(performance.now() / 1000 % (0.35 / speed)).toFixed(3)}s` : null };
      if (kind === 'motor') out.push(s('rect', { x:mid - 44, y:39, width:20, height:24, rx:6, fill:'#c9ced6', stroke:'#6b7280' }), s('rect', { x:mid - 28, y:36, width:44, height:30, rx:5, fill:'#f5b301', stroke:'#9a6f00' }),
        s('g', spin, s('circle', { cx:mid + 24, cy:51, r:20, fill:'#222' }), s('circle', { cx:mid + 24, cy:51, r:12, fill:'#f5b301' }), s('path', { d:`M${mid + 12} 51h24M${mid + 24} 39v24`, stroke:'#222', 'stroke-width':3 })));
      if (kind === 'fan') out.push(s('rect', { x:mid - 25, y:27, width:50, height:50, rx:7, fill:'#15171c' }), s('circle', { cx:mid, cy:52, r:22, fill:'#2b2f36' }),
        s('g', spin, s('circle', { cx:mid, cy:52, r:22, fill:'none' }), [0,1,2,3,4,5,6].map(i => s('path', { d:`M${mid} 52q8 -4 6 -20q-12 2 -6 20Z`, fill:'#7b828c', transform:`rotate(${i * 360 / 7} ${mid} 52)` })), s('circle', { cx:mid, cy:52, r:7, fill:'#4b515b' })));
      if (kind === 'pump') { out.push(s('rect', { x:mid + 6, y:36, width:30, height:9, fill:'#d5d9de', stroke:'#8b929c' }), s('rect', { x:mid - 24, y:34, width:34, height:42, rx:9, fill:'#1d4ed8', stroke:'#0b2a7a' }),
          s('g', spin, s('circle', { cx:mid - 7, cy:56, r:11, fill:'#e9edf0' }), s('path', { d:`M${mid - 17} 56h20M${mid - 7} 46v20`, stroke:'#1d4ed8', 'stroke-width':3 })));
        if (run) for (let i = 0; i < 3; i++) { const q = (performance.now() / 600 + i / 3) % 1; out.push(s('circle', { cx:mid + 38 + q * 12, cy:41 + q * q * 30, r:3, fill:'#7dd3fc' })); } }
      out.push(t(g.w - 22, 72, run ? (kind === 'pump' ? 'FLOW' : v.level < 0 ? 'REV' : 'ON') : 'OFF'));
      break;
    }
    case 'servo': { const a = (v.angle ?? 90) * Math.PI / 180, x = mid - Math.cos(a)*24, y = 52 - Math.sin(a)*24;
      out.push(s('rect', { x:mid - 36, y:52, width:72, height:6, fill:'#1e5fd0' }), s('rect', { x:mid - 24, y:46, width:48, height:30, rx:3, fill:'#1e5fd0', stroke:'#0b3a8a' }),
        s('circle', { cx:mid, cy:52, r:9, fill:'#d5d9de' }), s('line', { x1:mid, y1:52, x2:x, y2:y, stroke:'#f4f7ff', 'stroke-width':6, 'stroke-linecap':'round' }), s('circle', { cx:mid, cy:52, r:3, fill:'#555' }), t(g.w - 22, 44, (v.angle ?? 90) + '°')); break; }
    case 'relay': g.d.relays.forEach((r, i) => { const x = g.d.relays.length === 1 ? mid - 22 : mid - 48 + i*52;
      out.push(s('rect', { x, y:30, width:44, height:40, rx:3, fill:'#1e6fd0', stroke:'#0b3a8a' }), t(x + 22, 43, '5V RELAY', { style:'font-size:6.5px' }), t(x + 22, 52, '10A 250V', { style:'font-size:6px' }),
        s('circle', { cx:x + 9, cy:62, r:4, fill:v['r'+i] ? '#35ff6a' : '#223', style:v['r'+i] ? 'filter:drop-shadow(0 0 5px #35ff6a)' : null }), t(x + 28, 65, v['r'+i] ? 'ON' : 'OFF')); }); break;
    case 'lcd': out.push(s('rect', { x:10, y:30, width:g.w-20, height:70, rx:4, fill:v.powered ? '#1b5e20' : '#263238' }),
      ...(v.rows || []).map((row, i) => s('text', { x:18, y:46 + i*16, style:'font-family:monospace;font-size:12px;fill:#d4ffb0;white-space:pre', 'xml:space':'preserve', textLength:row.length * (g.w-36) / row.length, lengthAdjust:'spacingAndGlyphs' }, row))); break;
    case 'oled': out.push(s('rect', { x:10, y:30, width:g.w-20, height:86, rx:4, fill:'#000' }),
      ...(v.rows || []).map((row, i) => s('text', { x:16, y:41 + i*10, style:'font-family:monospace;font-size:9px;fill:#6fe3ff;white-space:pre', 'xml:space':'preserve' }, row))); break;
  }
  if (on && g.d.visual === 'led') { const c = LED_COLORS[part.color] || LED_COLORS.red;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; out.push(s('line', { x1:mid + Math.cos(a) * 19, y1:48 + Math.sin(a) * 19, x2:mid + Math.cos(a) * 25, y2:48 + Math.sin(a) * 25, stroke:c, 'stroke-width':2.5, opacity:v.level })); } }
  if (on && g.d.visual === 'buzzer') for (let i = 0; i < 2; i++) { const p = (performance.now() / 500 + i / 2) % 1;
    out.push(s('circle', { cx:mid, cy:50, r:22 + p * 18, fill:'none', stroke:'#ffd54f', 'stroke-width':2, opacity:1 - p })); }
  return out;
}

async function lab(projectId, review) {
  const preset = PROJECTS.find(p => p.id === projectId);
  app.replaceChildren(h('div', { class:'wrap' }, 'Opening the lab…'));
  let existing, locked = false;
  const draftKey = !review && `draft:${session.batch}:${projectId}`;
  if (review) existing = (await call('project', { batch:review.batch, projectId })).project;
  else { const r = await call('projects'); locked = r.locked; existing = r.projects.find(p => p.projectId === projectId); }
  const local = !review && read(draftKey);
  const src = local && (!existing || local.updated > existing.updated) ? local : existing;
  const title = src?.title || preset?.title || read('title:' + projectId) || 'Custom project';

  const design = src ? structuredClone(src.design) : { parts:[], wires:[] };
  let code = src?.code || '', fileName = src?.fileName || '';
  let passedFor = src?.simPassed ? JSON.stringify([design.parts.map(p => [p.id, p.type]), design.wires, code]) : null;
  const signature = () => JSON.stringify([design.parts.map(p => [p.id, p.type]), design.wires, code]);
  const passed = () => passedFor === signature();

  let runner = null, preview, frame = 0, started = 0, armed = null, selected = null, zoom = window.innerWidth < 700 ? 0.8 : 1, lastDraw = 0, audio = null, osc = null;

  const svg = s('svg', { class:'canvas' });
  const scenes = new Map();      // part id -> scene group, refreshed on its own timer
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const checks = h('div'), controls = h('div', { class:'readings' }), serial = h('pre', { class:'serial' }), status = h('span', { class:'tag' }, 'Stopped');
  const cloudText = h('pre', { class:'serial cloud' }), cloudBox = h('div', { hidden:true }, h('h4', {}, 'Data sent to the cloud'), cloudText);
  const submitBtn = h('button', { class:'primary', onclick:() => save(true) }, 'Submit project');
  const fileLabel = h('div', { class:'msg' });
  const editor = h('textarea', { class:'code', spellcheck:'false', 'aria-label':'Arduino code', placeholder:'Upload your .ino file above. You can edit it here afterwards.', readonly:!!review || !fileName,
    oninput:e => { code = e.target.value; stop(); changed(); } });
  editor.value = code;

  function changed() {
    if (!review) write(draftKey, { projectId, title, design, code, fileName, simPassed:passed(), updated:Date.now() });
    fileLabel.textContent = fileName ? `Uploaded: ${fileName}` : 'No code uploaded yet (mandatory)';
    fileLabel.className = 'msg' + (fileName ? ' good' : ' bad');
    submitBtn.disabled = locked || !passed() || !fileName;
  }
  function rebuild() {          // the circuit changed
    stop();
    preview = Sim.createCircuit(design);
    changed(); draw(); drawControls(); drawChecks();
  }

  /* canvas */
  const point = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom]; };
  function draw() {
    const circuit = runner?.circuit || preview;
    const view = circuit.refresh();
    const geo = new Map(design.parts.filter(p => own(BOARDS, p.type) || own(PARTS, p.type)).map(p => [p.id, { p, g:geometry(p) }]));
    const maxX = Math.max(900, ...[...geo.values()].map(x => x.p.x + x.g.w + 80));
    const maxY = Math.max(600, ...[...geo.values()].map(x => x.p.y + x.g.h + 80));
    svg.setAttribute('width', maxX * zoom); svg.setAttribute('height', maxY * zoom); svg.setAttribute('viewBox', `0 0 ${maxX} ${maxY}`);
    const at = k => { const [id, pin] = k.split('.'); const x = geo.get(id), q = x?.g.pins[pin]; return q ? [x.p.x + q[0], x.p.y + q[1]] : null; };

    scenes.clear();
    const pinNodes = [];     // drawn above the wires so a used pin can still be tapped
    const partNodes = [...geo.values()].map(({ p, g }) => {
      const board = own(BOARDS, p.type);
      const fill = board ? g.d.color : g.d.grid ? '#e8e6df' : Art.pcb(p.type);
      return s('g', { class:'part' + (selected === p.id ? ' sel' : ''), transform:`translate(${p.x},${p.y})` },
        s('rect', { class:'body grab', width:g.w, height:g.h, rx:3, fill, onpointerdown:e => drag(e, p) }),
        picture(p, g, board),
        s('text', { x:g.w/2, y:g.d.grid ? 133 : 18, 'text-anchor':'middle', style:'font-weight:700;font-size:11px' + (g.d.grid ? ';fill:#333' : '') }, g.d.name),
        drawVisual(p, g, view.get(p.id) || {}),
        g.scene ? sceneNode(p, g, circuit) : null,
        Object.entries(g.pins).map(([name, [x, y, label]]) => {
          const k = p.id + '.' + name;
          const tx = x === 0 ? 10 : x === g.w ? g.w - 10 : x;
          return s('g', {},
            label && !g.d.grid ? s('text', { x:tx, y:y === 0 ? -9 : y + 3.5, style:y === 0 ? 'fill:#17203a;font-weight:700' : null, 'text-anchor':x === 0 ? 'start' : x === g.w ? 'end' : 'middle' }, board ? label.replace('GND2', 'GND') : label) : null,
            g.d.grid && label && name.endsWith('1') ? s('text', { x:20, y:y + 3, style:`fill:${label === '+' ? '#d50000' : '#1565c0'};font-weight:700` }, label) : null,
            pinNodes.push(s('circle', { class:'pin' + (armed === k ? ' armed' : ''), 'data-pin':k, cx:p.x + x, cy:p.y + y, r:5.5, onclick:() => pinClick(k) }, s('title', {}, `${g.d.name}: ${name}`))) && null);
        }));
    });
    const side = k => { const [id, pin] = k.split('.'); const x = geo.get(id), q = x.g.pins[pin]; return q[1] === 0 && !x.g.d.grid ? 'up' : q[0] === 0 ? -1 : q[0] === x.g.w ? 1 : 0; };
    const style = design.wireStyle || '90';
    const wireNodes = design.wires.map(([a, b, chosen], i) => {
      const p = at(a), q = at(b); if (!p || !q) return null;
      const power = /\.(5V|3V3|VIN|VCC(IN|\d)?|VDD|\+)$/;
      const ground = /\.(GND(IN|\d)?|VSS|-|K)$/;
      const auto = ground.test(a) || ground.test(b) ? '#111' : power.test(a) || power.test(b) ? '#d50000' : COLORS[i % COLORS.length];
      return s('path', { class:'wire' + (selected === 'w' + i ? ' sel' : ''), d:Art.wire([...p, side(a)], [...q, side(b)], style, i), stroke:WIRE_COLORS[chosen] || auto,
        'data-wire':i, onclick:() => { selected = 'w' + i; draw(); showColors(); } });
    });
    svg.replaceChildren(...partNodes, ...wireNodes.filter(Boolean), ...pinNodes);
  }
  /* the drawing of the real board or part, behind the pins */
  function picture(p, g, board) {
    let nodes = [];
    if (board) nodes = Art.board(s, g.d, g.w, g.h);
    else if (g.d.grid) nodes = [s('rect', { x:8, y:90, width:g.w - 16, height:5, fill:'#cfccc2' }),
      ...[20, 38].map(y => s('line', { x1:30, y1:y - 8, x2:g.w - 8, y2:y - 8, stroke:y === 20 ? '#d50000' : '#1565c0', 'stroke-width':1 }))];
    else if (p.type === 'powerrail') nodes = [[64, '#d50000', '+'], [86, '#111', '−']].flatMap(([x, color, sign]) => [
      s('rect', { x, y:g.top - 8, width:10, height:g.h - g.top, rx:3, fill:color }), s('text', { x:x + 5, y:g.top + 3, 'text-anchor':'middle' }, sign)]);
    else if (g.hardware) {
      const x = p.type === 'resistor' ? 30 : 52, y = g.top - 8, w = g.w - x - (p.type === 'l298n' ? 52 : p.type === 'resistor' ? 30 : 8), ht = g.h - y - 6, k = Math.min(w / 100, ht / 56);
      nodes = [s('g', { transform:`translate(${x + (w - 100 * k) / 2} ${y + (ht - 56 * k) / 2}) scale(${k})`, 'data-hardware':p.type }, Art.hardware(s, p.type))];
    }
    return s('g', { class:'art', onpointerdown:e => drag(e, p) }, nodes);
  }
  function paintScene(entry) {
    const { node, p, w } = entry, state = (runner?.circuit || preview).state.get(p.id);
    if (state) node.replaceChildren(...Effects.scene(s, p.type, state, w, still ? 0 : performance.now() / 1000));
  }
  function sceneNode(p, g) {
    const toggle = (PARTS[p.type].inputs || []).find(i => i.toggle);
    const node = s('g', { transform:'translate(8 28)', 'data-scene':p.type, class:toggle ? 'scene tap' : 'scene',
      onpointerdown:e => {
        if (!toggle) return drag(e, p);
        e.preventDefault();
        const next = preview.state.get(p.id)[toggle.key] ? 0 : 1;
        inputs.set(p.id + '|' + toggle.key, next); preview.setInput(p.id, toggle.key, next); runner?.circuit.setInput(p.id, toggle.key, next);
        drawControls(); draw();
      } });
    const entry = { node, p, w:g.w - 16 };
    scenes.set(p.id, entry); paintScene(entry);
    return node;
  }
  function drag(e, p) {
    selected = p.id; showColors();
    if (review) return;
    e.preventDefault();
    const [x0, y0] = point(e), px = p.x, py = p.y;
    const move = ev => { const [x, y] = point(ev); p.x = Math.max(10, Math.round((px + x - x0) / 10) * 10); p.y = Math.max(10, Math.round((py + y - y0) / 10) * 10); draw(); };
    const up = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); changed(); draw(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    draw();
  }
  function pinClick(k) {
    if (review) return;
    if (!armed) { armed = k; draw(); return; }
    if (armed !== k && !design.wires.some(w => w.includes(k) && w.includes(armed))) { design.wires.push(wireColor ? [armed, k, wireColor] : [armed, k]); armed = null; rebuild(); }
    else { armed = null; draw(); }
  }
  // first place on the canvas where the new part does not cover another one
  function freeSpot(type) {
    const size = geometry({ type });
    const used = design.parts.filter(p => own(BOARDS, p.type) || own(PARTS, p.type)).map(p => ({ x:p.x, y:p.y, ...geometry(p) }));
    for (let y = 20; y < 4000; y += 20)
      for (const x of [260, 460, 660, 40])
        if (!used.some(u => x < u.x + u.w + 20 && x + size.w + 20 > u.x && y < u.y + u.h + 20 && y + size.h + 20 > u.y)) return [x, y];
    return [40, 20];
  }
  function add(type) {
    if (own(BOARDS, type) && design.parts.some(p => own(BOARDS, p.type))) return toast('Only one controller board per project. Delete the current board first.');
    if (design.parts.length >= 60) return toast('Component limit reached.');
    const n = design.parts.length;
    const place = own(BOARDS, type) && !design.parts.length ? [40, 60] : freeSpot(type);
    design.parts.push({ id:'p' + Date.now().toString(36) + n, type, x:place[0], y:place[1] });
    rebuild();
  }
  function remove() {
    if (!selected) return toast('Tap a component or wire first, then press Delete.');
    if (selected[0] === 'w' && /^w\d+$/.test(selected)) design.wires.splice(+selected.slice(1), 1);
    else { design.parts = design.parts.filter(p => p.id !== selected); design.wires = design.wires.filter(w => !w.some(k => k.split('.')[0] === selected)); }
    selected = null; armed = null; showColors(); rebuild();
  }

  /* wire and LED colours */
  let wireColor = '';
  const picker = (label, names, auto, onpick) => h('select', { 'aria-label':label, onchange:e => onpick(e.target.value) },
    auto && h('option', { value:'' }, auto), names.map(n => h('option', { value:n }, n[0].toUpperCase() + n.slice(1))));
  const wireSelect = picker('Wire colour', Object.keys(WIRE_COLORS), 'Automatic', v => {
    const i = /^w\d+$/.test(selected || '') ? +selected.slice(1) : -1;
    if (i >= 0 && design.wires[i]) { design.wires[i] = v ? [design.wires[i][0], design.wires[i][1], v] : design.wires[i].slice(0, 2); selected = null; showColors(); changed(); draw(); }
    else wireColor = v;
  });
  const ledSelect = picker('LED colour', Object.keys(LED_COLORS), null, v => {
    const led = design.parts.find(p => p.id === selected && p.type === 'led');
    if (led) { led.color = v; changed(); draw(); }
  });
  const ledLabel = h('label', {}, 'LED colour ', ledSelect);
  const voltSelect = h('select', { 'aria-label':'Supply voltage', onchange:e => {
    const supply = design.parts.find(p => p.id === selected && p.type === 'battery');
    if (supply) { supply.volts = +e.target.value; stop(); rebuild(); }
  } }, [5, 6, 9, 12].map(v => h('option', { value:v }, v + ' V')));
  const voltLabel = h('label', {}, 'Supply voltage ', voltSelect);
  function showColors() {
    const led = design.parts.find(p => p.id === selected && p.type === 'led');
    ledLabel.hidden = !led; if (led) ledSelect.value = led.color || 'red';
    const supply = design.parts.find(p => p.id === selected && p.type === 'battery');
    voltLabel.hidden = !supply; if (supply) voltSelect.value = supply.volts || 12;
    const wire = /^w\d+$/.test(selected || '') && design.wires[+selected.slice(1)];
    wireSelect.value = wire ? wire[2] || '' : wireColor;
  }
  const shapeSelect = h('select', { 'aria-label':'Wire shape', onchange:e => { design.wireStyle = e.target.value; changed(); draw(); } },
    [['90', '90° bends'], ['45', '45° bends'], ['straight', 'Straight'], ['curved', 'Curved']].map(([v, label]) => h('option', { value:v }, label)));
  shapeSelect.value = design.wireStyle || '90';
  const colorBar = h('div', { class:'colorbar' }, h('label', {}, 'Wire shape ', shapeSelect), h('label', {}, 'Wire colour ', wireSelect), ledLabel, voltLabel);

  /* sensor controls */
  const inputs = new Map();   // remembered sensor values across runs
  function applyInputs(c) { for (const [k, v] of inputs) { const [id, key] = k.split('|'); if (c.state.has(id)) c.setInput(id, key, v); } }
  function drawControls() {
    const list = design.parts.filter(p => PARTS[p.type]?.inputs);
    controls.replaceChildren(...(list.length ? list.flatMap(p => PARTS[p.type].inputs.map(i => {
      const k = p.id + '|' + i.key, value = inputs.get(k) ?? i.value;
      const apply = v => { inputs.set(k, v); preview.setInput(p.id, i.key, v); runner?.circuit.setInput(p.id, i.key, v); draw(); };
      const name = `${PARTS[p.type].name}: ${i.label}`;
      if (i.toggle) {
        const box = h('input', { type:'checkbox', onchange:e => apply(+e.target.checked) });
        box.checked = !!value;
        return h('label', { class:'control' }, box, ' ' + name);
      }
      const range = { min:i.min, max:i.max, step:i.step || 1 };
      const bar = h('input', { type:'range', ...range, 'aria-label':name, oninput:e => { exact.value = e.target.value; apply(+e.target.value); } });
      const exact = h('input', { type:'number', ...range, step:'any', 'aria-label':name + ' exact value', onchange:e => {
        const v = e.target.value === '' ? +bar.value : Math.min(i.max, Math.max(i.min, +e.target.value));
        e.target.value = bar.value = v; apply(v);
      } });
      bar.value = exact.value = value;
      return h('div', { class:'control' }, h('div', {}, name), h('div', { class:'reading' }, bar, exact, h('span', {}, i.unit)));
    })) : [h('p', { class:'control' }, 'Add sensors to control their values here.')]));
    applyInputs(preview);
  }
  function drawChecks() {
    const { errors, notes } = preview.staticCheck();
    const missing = (preset?.parts || []).filter(t => !design.parts.some(p => p.type === t)).map(t => PARTS[t].name);
    const items = [
      ...errors.map(m => ['bad', m]), ...notes.map(m => ['', m]),
      ...(missing.length ? [['', 'Suggested components not yet added: ' + missing.join(', ')]] : []),
      ...[...(runner?.circuit.warnings || [])].map(m => ['', m]),
      ...(runner?.error ? [['bad', runner.error]] : []),
      ...(passed() ? [['good', 'Simulation passed for this design and code.']] : []),
    ];
    const key = JSON.stringify(items);
    if (checks.dataset.key === key) return;
    checks.dataset.key = key;
    checks.replaceChildren(...(items.length ? items.map(([c, m]) => h('div', { class:'msg ' + c }, m)) : [h('div', { class:'msg good' }, 'Wiring looks fine. Press Run.')]));
  }

  /* run / stop */
  function beep(on) {
    if (on && !osc && audio) { osc = audio.createOscillator(); const gain = audio.createGain(); gain.gain.value = 0.04; osc.frequency.value = 880; osc.connect(gain).connect(audio.destination); osc.start(); }
    if (!on && osc) { osc.stop(); osc = null; }
  }
  /* sends a sketch's request through the lab server, at most about once a second each */
  let queue = 0;
  async function transport(req) {
    if (review) return { code:-1, body:'Data is not sent while a judge reviews a project.' };
    const now = Date.now(), at = Math.max(now, queue);
    queue = at + 400;
    if (at - now > 5000) return { code:-1, body:'Too many requests. Add a delay in your code.' };
    if (at > now) await new Promise(done => setTimeout(done, at - now));
    return call('iot', req);
  }
  function drawCloud(lines) {
    cloudBox.hidden = !lines.length;
    const text = lines.join('\n');
    if (cloudText.textContent !== text) { cloudText.textContent = text; cloudText.scrollTop = cloudText.scrollHeight; }
  }
  function run() {
    stop();
    if (!fileName) return toast('Upload your .ino code first. It is mandatory.');
    try { runner = Sim.createRunner(code, design, { transport }); } catch (e) { toast(e.message); status.textContent = 'Error'; checks.dataset.key = ''; drawChecks(); checks.prepend(h('div', { class:'msg bad' }, e.message)); return; }
    applyInputs(runner.circuit);
    queue = 0; drawCloud([]);
    try { audio ||= new AudioContext(); audio.resume(); } catch { audio = null; }
    status.textContent = 'Running'; started = performance.now();
    const tick = now => {
      if (!runner) return;
      runner.step(now - started);
      if (now - lastDraw > 90) {
        lastDraw = now;
        draw(); drawChecks();
        const text = runner.circuit.serial();
        drawCloud(runner.circuit.cloudLog);
        if (serial.textContent !== text) { serial.textContent = text; serial.scrollTop = serial.scrollHeight; }
        beep(design.parts.some(p => p.type === 'buzzer' && runner.circuit.view.get(p.id).level > 0));
        if (runner.passed && !passed()) { passedFor = signature(); changed(); }
        status.textContent = runner.error ? 'Error' : `Running ${(runner.time / 1000).toFixed(0)}s`;
      }
      if (runner.error) { passedFor = null; changed(); drawChecks(); beep(false); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function stop() {
    cancelAnimationFrame(frame); beep(false);
    if (runner) { runner = null; status.textContent = 'Stopped'; if (preview) { draw(); drawChecks(); } }
  }

  async function save(submit) {
    try {
      if (submit && !confirm('Submit this project for judging?')) return;
      await call('save', { projectId, title, design, code, fileName, simPassed:passed(), submit, serial:serial.textContent });
      write(draftKey, null);
      toast(submit ? 'Project submitted to the judges ✔' : 'Draft saved ✔');
    } catch (e) { toast(e.message); }
  }

  const upload = h('input', { type:'file', accept:'.ino,.cpp,.txt', 'aria-label':'Upload Arduino code', onchange:async e => {
    const f = e.target.files[0]; if (!f) return;
    const problem = !/\.(ino|cpp|txt)$/i.test(f.name) ? 'Not uploaded: choose a .ino file.'
      : f.size > MAX_CODE ? `Not uploaded: the file is ${(f.size / 1e6).toFixed(1)} MB and the limit is 1 MB.` : '';
    if (problem) { e.target.value = ''; fileLabel.textContent = problem; fileLabel.className = 'msg bad'; return toast(problem); }
    code = await f.text(); fileName = f.name.slice(0, 80); editor.value = code; editor.readOnly = false; stop(); changed(); drawChecks(); e.target.value = '';
  } });
  const serialInput = h('input', { placeholder:'Send to Serial', 'aria-label':'Serial input', onkeydown:e => { if (e.key === 'Enter' && runner) { runner.circuit.send(e.target.value + '\n'); e.target.value = ''; } } });

  const palette = h('div', { class:'panel palette' },
    [['Arduino boards', 'arduino'], ['ESP boards', 'esp']].map(([label, family]) => [h('h4', {}, label),
      Object.entries(BOARDS).filter(([, b]) => b.family === family).map(([t, b]) => h('button', { onclick:() => add(t) }, '+ ' + b.name))]),
    CATEGORIES.map(cat => [h('h4', {}, cat), Object.entries(PARTS).filter(([, p]) => p.cat === cat).map(([t, p]) => h('button', { onclick:() => add(t) }, '+ ' + p.name))]));

  const center = h('div', { class:'panel' },
    h('div', { class:'toolbar' },
      h('button', { class:'primary', onclick:run }, 'Run'), h('button', { onclick:stop }, 'Stop'), status,
      !review && h('button', { onclick:remove }, 'Delete'),
      !review && h('button', { onclick:() => { if (confirm('Clear all components and wires?')) { design.parts = []; design.wires = []; rebuild(); } } }, 'Clear'),
      h('button', { 'aria-label':'Zoom in', onclick:() => { zoom = Math.min(1.8, zoom + 0.2); draw(); } }, 'Zoom in'),
      h('button', { 'aria-label':'Zoom out', onclick:() => { zoom = Math.max(0.4, zoom - 0.2); draw(); } }, 'Zoom out'),
      !review && h('button', { disabled:locked, onclick:() => save(false) }, 'Save draft'),
      !review && submitBtn),
    !review && colorBar,
    h('div', { class:'stage' }, svg),
    h('h4', { class:'readings-title' }, 'Sensor readings (change them any time, also while running)'), controls,
    h('small', { class:'hint' }, review ? 'Review mode: press Run and change sensor values.' : 'Tap one pin, then another, to wire them. Tap a wire or part, then Delete. Relays are active LOW.'));

  const side = h('div', { class:'panel side' },
    review && review.form,
    h('h4', {}, 'Arduino code'), !review && upload, fileLabel, editor,
    h('h4', {}, 'Serial monitor'), serial, serialInput, cloudBox,
    h('h4', {}, 'Checks'), checks);

  if (review && src.serial) serial.textContent = src.serial;
  app.replaceChildren(
    h('div', { class:'labhead' },
      h('a', { class:'btn', href:review ? '#judge' : '#projects' }, 'Back'),
      h('h3', {}, title),
      h('dl', { class:'titleblock' }, (review ? [['Batch', review.batch]] : [['Batch', session.batch], ['Team lead', session.lead], ['Room', session.room]])
        .map(([k, v]) => h('div', {}, h('dt', {}, k), h('dd', {}, v))))),
    h('div', { class:'lab' }, review ? h('div', { class:'panel palette' }, h('h4', {}, 'Components used'), design.parts.map(p => h('div', {}, (BOARDS[p.type] || PARTS[p.type])?.name))) : palette, center, side));
  const onKey = e => { if ((e.key === 'Delete' || e.key === 'Backspace') && !review && selected && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) remove(); };
  document.addEventListener('keydown', onKey);
  const animate = still ? 0 : setInterval(() => scenes.forEach(paintScene), 80);
  stopLab = () => { clearInterval(animate); stop(); audio?.close(); document.removeEventListener('keydown', onKey); };
  showColors();
  rebuild();
}

/* ---------- judge / admin ---------- */
let overview = null;
const average = r => { const v = Object.values(r || {}); return v.length ? (v.reduce((a, b) => a + b.total, 0) / v.length).toFixed(1) : ''; };

/* approve, block, reset or delete accounts (admin only) */
function accounts() {
  const act = async (action, data, done) => { try { await call(action, data); toast(done); await judge(); } catch (e) { toast(e.message); } };
  const buttons = (type, id, status, label) => h('td', {},
    status === 'approved'
      ? h('button', { onclick:() => act('approve', { type, id, approved:false }, 'Access blocked') }, 'Block')
      : h('button', { class:'primary', onclick:() => act('approve', { type, id, approved:true }, 'Account approved') }, 'Approve'),
    h('button', { onclick:() => { const password = prompt(`New password for ${label}`); if (password) act('reset', { type, id, password }, 'Password changed'); } }, 'Reset password'),
    h('button', { class:'danger', onclick:() => {
      const lost = type === 'team' ? 'its projects and scores' : 'the scores this judge gave';
      if (confirm(`Delete ${label}? This also deletes ${lost}. It cannot be undone.`)) act('remove', { type, id }, 'Account deleted');
    } }, 'Delete'));
  const state = s => h('td', {}, h('span', { class:'tag ' + (s === 'approved' ? 'submitted' : 'draft') }, s === 'approved' ? 'Approved' : 'Not approved'));
  const order = (a, b) => (a.status === 'approved') - (b.status === 'approved') || a.created - b.created;
  const table = (heads, rows) => h('div', { class:'table' }, h('table', {}, h('thead', {}, h('tr', {}, heads.map(x => h('th', {}, x)))), h('tbody', {}, rows)));
  const pending = overview.teams.filter(t => t.status !== 'approved');
  return h('div', { style:'margin-bottom:34px' },
    h('h2', {}, 'Team accounts'),
    pending.length > 1 && h('button', { onclick:async () => {
      if (!confirm(`Approve all ${pending.length} waiting teams?`)) return;
      try { for (const t of pending) await call('approve', { type:'team', id:t.batch, approved:true }); toast('Teams approved'); } catch (e) { toast(e.message); }
      judge().catch(e => toast(e.message));
    } }, `Approve all waiting teams (${pending.length})`),
    table(['Batch','Team lead','Room','College','Status','Actions'], [...overview.teams].sort(order).map(t =>
      h('tr', {}, h('td', {}, t.batch), h('td', {}, t.lead), h('td', {}, t.room), h('td', {}, t.college), state(t.status), buttons('team', t.batch, t.status, 'batch ' + t.batch)))),
    h('h2', { style:'margin-top:30px' }, 'Judge accounts'),
    overview.judges.length ? table(['Name','Username','Status','Actions'], [...overview.judges].sort(order).map(j =>
      h('tr', {}, h('td', {}, j.name), h('td', {}, j.username), state(j.status), buttons('judge', j.username, j.status, 'judge ' + j.name))))
      : h('p', {}, 'No judge has requested an account yet. Judges use Judge login, then Request an account.'));
}

async function judge() {
  app.replaceChildren(h('div', { class:'wrap' }, 'Loading all batches…'));
  overview = await call('overview');
  const rows = overview.teams.filter(t => t.status === 'approved').flatMap(t => (t.projects.length ? t.projects : [null]).map(p => ({ t, p, score:p ? average(overview.reviews[`${t.batch}|${p.projectId}`]) : '' })))
    .sort((a, b) => (b.score || -1) - (a.score || -1) || a.t.batch.localeCompare(b.t.batch));
  const body = h('tbody');
  const filter = h('input', { placeholder:'Search batch, room, lead or project…', oninput:() => fill() });
  function fill() {
    const q = filter.value.toLowerCase();
    body.replaceChildren(...rows.filter(({ t, p }) => `${t.batch} ${t.room} ${t.lead} ${p?.title || ''}`.toLowerCase().includes(q)).map(({ t, p, score }) => h('tr', {},
      h('td', {}, t.batch), h('td', {}, t.lead), h('td', {}, t.room), h('td', {}, t.college),
      h('td', {}, p?.title || '—'), h('td', {}, h('span', { class:'tag ' + (p?.status || '') }, p?.status || 'not started')),
      h('td', {}, score),
      h('td', {}, p && h('a', { class:'btn', href:`#review/${t.batch}/${p.projectId}` }, 'Check design')))));
  }
  function exportCsv() {
    const cell = v => { let x = String(v ?? ''); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return `"${x.replace(/"/g, '""')}"`; };
    const lines = [['Batch','Team lead','Room','College','Members','Project','Status','Average score'], ...rows.map(({ t, p, score }) => [t.batch, t.lead, t.room, t.college, t.members, p?.title, p?.status, score])];
    const a = h('a', { href:URL.createObjectURL(new Blob(['﻿' + lines.map(l => l.map(cell).join(',')).join('\n')], { type:'text/csv' })), download:'hackathon-results.csv' });
    a.click();
  }
  app.replaceChildren(h('div', { class:'wrap' },
    session.role === 'admin' && accounts(),
    h('h2', {}, session.role === 'admin' ? 'Projects and scores' : 'Judge panel'),
    h('p', {}, `${overview.teams.filter(t => t.status === 'approved').length} approved team(s) · ${rows.filter(r => r.p?.status === 'submitted').length} submitted project(s) · ${overview.locked ? 'Submissions CLOSED' : 'Submissions open'}`),
    h('div', { class:'row', style:'margin:10px 0;flex-wrap:wrap' },
      h('button', { onclick:() => judge().catch(e => toast(e.message)) }, 'Refresh'), h('button', { onclick:exportCsv }, 'Export CSV'),
      session.role === 'admin' && h('button', { class:'danger', onclick:async () => { try { await call('lock', { locked:!overview.locked }); judge(); } catch (e) { toast(e.message); } } }, overview.locked ? 'Open submissions' : 'Close submissions')),
    filter,
    h('div', { class:'table', style:'margin-top:10px' }, h('table', {}, h('thead', {}, h('tr', {}, ['Batch','Team lead','Room','College','Project','Status','Score /100',''].map(x => h('th', {}, x)))), body))));
  fill();
}

async function review(batch, projectId) {
  overview ||= await call('overview');
  const mine = overview.reviews[`${batch}|${projectId}`]?.[session.id];
  const labels = ['Circuit design', 'Code quality', 'Working output', 'Innovation'];
  const marks = labels.map((l, i) => h('input', { type:'number', min:0, max:25, value:mine?.scores[i] ?? 0, 'aria-label':l }));
  const remarks = h('textarea', { rows:3, placeholder:'Remarks', maxlength:500 }); remarks.value = mine?.remarks || '';
  const form = h('div', {}, h('h4', {}, 'Score (25 marks each)'), labels.map((l, i) => h('div', { class:'control' }, l, marks[i])), remarks,
    h('button', { class:'primary', onclick:async () => { try { const r = await call('review', { batch, projectId, scores:marks.map(m => +m.value), remarks:remarks.value }); overview.reviews[`${batch}|${projectId}`] = r.review; toast('Score saved ✔'); } catch (e) { toast(e.message); } } }, 'Save score'));
  await lab(projectId, { batch, form });
}

/* ---------- router ---------- */
async function route() {
  stopLab?.(); stopLab = null; nav();
  const [page, a, b] = location.hash.slice(1).split('/');
  try {
    if (page === 'register') register();
    else if (page === 'login') login();
    else if (page === 'staff') staffLogin();
    else if (page === 'judgelogin') judgeLogin();
    else if (page === 'judgeregister') judgeRegister();
    else if (page === 'projects' || page === 'lab') {
      if (session?.role !== 'team') location.hash = '#login';
      else if (page === 'lab' && /^[a-z0-9_-]{1,30}$/i.test(a || '')) await lab(a);
      else await projects();
    } else if (page === 'judge' || page === 'review') {
      if (!isStaff()) location.hash = '#judgelogin'; else if (page === 'review') await review(a, b); else await judge();
    } else home();
  } catch (e) { app.replaceChildren(h('div', { class:'wrap' }, h('div', { class:'msg bad' }, e.message), h('button', { onclick:route }, 'Try again'))); }
}
window.addEventListener('hashchange', route);
nav(); route();
const hide = () => document.getElementById('loader').classList.add('done');
window.addEventListener('load', () => setTimeout(hide, 2200));
setTimeout(hide, 6000);
})();
