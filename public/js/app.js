(function () {
'use strict';
const { BOARDS, PARTS, PROJECTS } = Catalog;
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

async function call(action, data = {}) {
  let r, body;
  try {
    r = await fetch('/api', { method:'POST', headers:{ 'Content-Type':'application/json', ...(session && { Authorization:'Bearer ' + session.token }) }, body:JSON.stringify({ action, ...data }) });
    body = await r.json();
  } catch { throw new Error('Cannot reach the server. Check your internet connection.'); }
  if (!r.ok) {
    if (r.status === 401 && session && action !== 'login' && action !== 'staff') { setSession(null); location.hash = '#login'; }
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
  if (!session) n.append(link('#register', 'Register team'), link('#login', 'Team login'), link('#staff', 'Admin and judges'));
  else {
    n.append(isStaff() ? link('#judge', 'Judge panel') : link('#projects', 'My projects'),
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
          !session && h('a', { class:'btn', href:'#login' }, 'Team login'))),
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
const register = () => formPage('Register your team', [['batch','Batch number',null,true], ['lead','Team lead name',null,true], ['room','Room number',null,true],
  ['college','College name'], ['members','Team members (comma separated)'], ['password','Create password (6+ characters)','password',true], ['eventCode','Event code (if the organiser gave one)']], 'Create account', enter('#projects', 'register'));
const login = () => formPage('Team login', [['batch','Batch number',null,true], ['password','Password','password',true]], 'Login', enter('#projects', 'login'));
const staffLogin = () => formPage('Admin / Judge login', [['name','Your name',null,true], ['password','Staff password','password',true]], 'Login', enter('#judge', 'staff'));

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
  const visual = { lcd:78, oled:92 }[d.visual] || 50;
  const w = d.visual === 'lcd' || d.visual === 'oled' ? 232 : board ? 170 : 150;
  const rows = Math.max(L.length, R.length);
  const hgt = Math.max(30 + rows * 17 + 8, d.visual ? 30 + visual + (rows ? rows * 17 : 0) + 8 : 0);
  const top = d.visual ? 30 + visual : 34;
  const height = Math.max(hgt, top + rows * 17);
  L.forEach((p, i) => pins[p] = [0, top + i*17, p]);
  R.forEach((p, i) => pins[p] = [w, top + i*17, p]);
  T.forEach((p, i) => pins[p] = [45 + i*55, 0, p]);
  return { w, h:height, pins, d, visual };
}

function drawVisual(part, g, v) {
  const mid = g.w / 2, out = [], on = (v.level || 0) > 0;
  const t = (x, y, str, attrs) => s('text', { x, y, 'text-anchor':'middle', ...attrs }, str);
  switch (g.d.visual) {
    case 'led': out.push(s('circle', { cx:mid, cy:48, r:15, fill:on ? '#ff3b30' : '#5a2a2a', opacity:on ? 0.45 + v.level*0.55 : 1, style:on ? 'filter:drop-shadow(0 0 9px #ff3b30)' : null })); break;
    case 'rgb': { const c = v.rgb || [0,0,0]; out.push(s('circle', { cx:mid, cy:48, r:15, fill:c.some(x => x) ? `rgb(${c.map(x => Math.round(x*255))})` : '#555' })); break; }
    case 'bulb': out.push(s('circle', { cx:mid, cy:48, r:16, fill:on ? '#ffe45c' : '#777', style:on ? 'filter:drop-shadow(0 0 12px #ffd000)' : null })); break;
    case 'buzzer': out.push(s('circle', { cx:mid, cy:48, r:14, fill:'#111' }), t(mid, 52, on ? '♪ BEEP' : 'quiet', { style:on ? 'fill:#ffd54f' : null })); break;
    case 'motor': case 'fan': case 'pump': {
      const run = Math.abs(v.level || 0) > 0;
      out.push(s('g', { class: run ? 'spin' + (v.level < 0 ? ' rev' : '') : null, style:run ? `animation-duration:${(0.35 / Math.abs(v.level)).toFixed(2)}s` : null },
        s('circle', { cx:mid, cy:50, r:17, fill:'#eceff1' }), s('path', { d:`M${mid-15} 50H${mid+15}M${mid} 35V65`, stroke:'#37474f', 'stroke-width':6 })));
      out.push(t(g.w - 28, 52, run ? (g.d.visual === 'pump' ? 'FLOW' : v.level < 0 ? 'REV' : 'ON') : 'OFF'));
      break;
    }
    case 'servo': { const a = (v.angle ?? 90) * Math.PI / 180;
      out.push(s('circle', { cx:mid, cy:58, r:5, fill:'#fff' }), s('line', { x1:mid, y1:58, x2:mid - Math.cos(a)*26, y2:58 - Math.sin(a)*26, stroke:'#fff', 'stroke-width':5 }), t(g.w - 22, 48, (v.angle ?? 90) + '°')); break; }
    case 'relay': g.d.relays.forEach((r, i) => out.push(s('rect', { x:36 + i*42, y:36, width:36, height:22, rx:4, fill:v['r'+i] ? '#2e7d32' : '#455a64' }), t(54 + i*42, 51, v['r'+i] ? 'ON' : 'OFF'))); break;
    case 'lcd': out.push(s('rect', { x:10, y:30, width:g.w-20, height:70, rx:4, fill:v.powered ? '#1b5e20' : '#263238' }),
      ...(v.rows || []).map((row, i) => s('text', { x:18, y:46 + i*16, style:'font-family:monospace;font-size:12px;fill:#d4ffb0;white-space:pre', 'xml:space':'preserve', textLength:row.length * (g.w-36) / row.length, lengthAdjust:'spacingAndGlyphs' }, row))); break;
    case 'oled': out.push(s('rect', { x:10, y:30, width:g.w-20, height:86, rx:4, fill:'#000' }),
      ...(v.rows || []).map((row, i) => s('text', { x:16, y:41 + i*10, style:'font-family:monospace;font-size:9px;fill:#6fe3ff;white-space:pre', 'xml:space':'preserve' }, row))); break;
  }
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
  const checks = h('div'), controls = h('div'), serial = h('pre', { class:'serial' }), status = h('span', { class:'tag' }, 'Stopped');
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

    const pinNodes = [];     // drawn above the wires so a used pin can still be tapped
    const partNodes = [...geo.values()].map(({ p, g }) => {
      const board = own(BOARDS, p.type);
      const fill = board ? g.d.color : g.d.grid ? '#8d8a80' : { Sensors:'#2f4a6d', Outputs:'#6d3544', Displays:'#355848', Basics:'#5a5348' }[g.d.cat];
      return s('g', { class:'part' + (selected === p.id ? ' sel' : ''), transform:`translate(${p.x},${p.y})` },
        s('rect', { class:'body grab', width:g.w, height:g.h, rx:3, fill, onpointerdown:e => drag(e, p) }),
        s('text', { x:g.w/2, y:g.d.grid ? 133 : 18, 'text-anchor':'middle', style:'font-weight:700;font-size:11px' }, g.d.name),
        drawVisual(p, g, view.get(p.id) || {}),
        Object.entries(g.pins).map(([name, [x, y, label]]) => {
          const k = p.id + '.' + name;
          const tx = x === 0 ? 10 : x === g.w ? g.w - 10 : x;
          return s('g', {},
            label && !g.d.grid ? s('text', { x:tx, y:y === 0 ? 38 : y + 3.5, 'text-anchor':x === 0 ? 'start' : x === g.w ? 'end' : 'middle' }, board ? label.replace('GND2', 'GND') : label) : null,
            g.d.grid && label && name.endsWith('1') ? s('text', { x:20, y:y + 3 }, label) : null,
            pinNodes.push(s('circle', { class:'pin' + (armed === k ? ' armed' : ''), 'data-pin':k, cx:p.x + x, cy:p.y + y, r:5.5, onclick:() => pinClick(k) }, s('title', {}, `${g.d.name}: ${name}`))) && null);
        }));
    });
    const wireNodes = design.wires.map(([a, b], i) => {
      const p = at(a), q = at(b); if (!p || !q) return null;
      const mx = (p[0] + q[0]) / 2, sag = Math.max(p[1], q[1]) + 25;
      const power = /\.(5V|3V3|VIN|VCC|VDD|\+)$/.test(a + '') || /\.(5V|3V3|VIN|VCC|VDD|\+)$/.test(b);
      const ground = /\.(GND2?|VSS|-|K)$/.test(a) || /\.(GND2?|VSS|-|K)$/.test(b);
      return s('path', { class:'wire' + (selected === 'w' + i ? ' sel' : ''), d:`M${p[0]} ${p[1]}Q${mx} ${sag} ${q[0]} ${q[1]}`, stroke:ground ? '#111' : power ? '#d50000' : COLORS[i % COLORS.length],
        onclick:() => { selected = 'w' + i; draw(); } });
    });
    svg.replaceChildren(...partNodes, ...wireNodes.filter(Boolean), ...pinNodes);
  }
  function drag(e, p) {
    selected = p.id;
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
    if (armed !== k && !design.wires.some(w => w.includes(k) && w.includes(armed))) { design.wires.push([armed, k]); armed = null; rebuild(); }
    else { armed = null; draw(); }
  }
  function add(type) {
    if (own(BOARDS, type) && design.parts.some(p => own(BOARDS, p.type))) return toast('Only one controller board per project. Delete the current board first.');
    if (design.parts.length >= 60) return toast('Component limit reached.');
    const n = design.parts.length;
    const place = own(BOARDS, type) ? [60, 60] : [300 + (n % 3) * 250, 30 + Math.floor(n / 3) * 170 % 680];
    design.parts.push({ id:'p' + Date.now().toString(36) + n, type, x:place[0], y:place[1] });
    rebuild();
  }
  function remove() {
    if (!selected) return toast('Tap a component or wire first, then press Delete.');
    if (selected[0] === 'w' && /^w\d+$/.test(selected)) design.wires.splice(+selected.slice(1), 1);
    else { design.parts = design.parts.filter(p => p.id !== selected); design.wires = design.wires.filter(w => !w.some(k => k.split('.')[0] === selected)); }
    selected = null; armed = null; rebuild();
  }

  /* sensor controls */
  const inputs = new Map();   // remembered sensor values across runs
  function applyInputs(c) { for (const [k, v] of inputs) { const [id, key] = k.split('|'); if (c.state.has(id)) c.setInput(id, key, v); } }
  function drawControls() {
    const list = design.parts.filter(p => PARTS[p.type]?.inputs);
    controls.replaceChildren(...(list.length ? list.flatMap(p => PARTS[p.type].inputs.map(i => {
      const k = p.id + '|' + i.key, value = inputs.get(k) ?? i.value;
      const out = h('b', {}, i.toggle ? '' : ` ${value}${i.unit}`);
      const el = h('input', { type:i.toggle ? 'checkbox' : 'range', min:i.min, max:i.max, 'aria-label':i.label,
        oninput:e => { const v = i.toggle ? +e.target.checked : +e.target.value; inputs.set(k, v); if (!i.toggle) out.textContent = ` ${v}${i.unit}`;
          preview.setInput(p.id, i.key, v); runner?.circuit.setInput(p.id, i.key, v); draw(); } });
      if (i.toggle) el.checked = !!value; else el.value = value;
      return h('div', { class:'control' }, h('div', {}, `${PARTS[p.type].name} — ${i.label}`, out), el);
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
  function run() {
    stop();
    if (!fileName) return toast('Upload your .ino code first. It is mandatory.');
    try { runner = Sim.createRunner(code, design); } catch (e) { toast(e.message); status.textContent = 'Error'; checks.dataset.key = ''; drawChecks(); checks.prepend(h('div', { class:'msg bad' }, e.message)); return; }
    applyInputs(runner.circuit);
    try { audio ||= new AudioContext(); audio.resume(); } catch { audio = null; }
    status.textContent = 'Running'; started = performance.now();
    const tick = now => {
      if (!runner) return;
      runner.step(now - started);
      if (now - lastDraw > 90) {
        lastDraw = now;
        draw(); drawChecks();
        const text = runner.circuit.serial();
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
    if (!/\.(ino|cpp|txt)$/i.test(f.name) || f.size > 30000) return toast('Choose a .ino file under 30 KB.');
    code = await f.text(); fileName = f.name.slice(0, 80); editor.value = code; editor.readOnly = false; stop(); changed(); drawChecks(); e.target.value = '';
  } });
  const serialInput = h('input', { placeholder:'Send to Serial', 'aria-label':'Serial input', onkeydown:e => { if (e.key === 'Enter' && runner) { runner.circuit.send(e.target.value + '\n'); e.target.value = ''; } } });

  const palette = h('div', { class:'panel palette' },
    h('h4', {}, 'Boards'), Object.entries(BOARDS).map(([t, b]) => h('button', { onclick:() => add(t) }, '+ ' + b.name)),
    ['Basics','Sensors','Outputs','Displays'].map(cat => [h('h4', {}, cat), Object.entries(PARTS).filter(([, p]) => p.cat === cat).map(([t, p]) => h('button', { onclick:() => add(t) }, '+ ' + p.name))]));

  const center = h('div', { class:'panel' },
    h('div', { class:'toolbar' },
      h('button', { class:'primary', onclick:run }, 'Run'), h('button', { onclick:stop }, 'Stop'), status,
      !review && h('button', { onclick:remove }, 'Delete'),
      !review && h('button', { onclick:() => { if (confirm('Clear all components and wires?')) { design.parts = []; design.wires = []; rebuild(); } } }, 'Clear'),
      h('button', { 'aria-label':'Zoom in', onclick:() => { zoom = Math.min(1.8, zoom + 0.2); draw(); } }, 'Zoom in'),
      h('button', { 'aria-label':'Zoom out', onclick:() => { zoom = Math.max(0.4, zoom - 0.2); draw(); } }, 'Zoom out'),
      !review && h('button', { disabled:locked, onclick:() => save(false) }, 'Save draft'),
      !review && submitBtn),
    h('div', { class:'stage' }, svg),
    h('small', { class:'hint' }, review ? 'Review mode: press Run and change sensor values.' : 'Tap one pin, then another, to wire them. Tap a wire or part, then Delete. Relays are active LOW.'));

  const side = h('div', { class:'panel side' },
    review && review.form,
    h('h4', {}, 'Arduino code'), !review && upload, fileLabel, editor,
    h('h4', {}, 'Sensor controls'), controls,
    h('h4', {}, 'Serial monitor'), serial, serialInput,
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
  stopLab = () => { stop(); audio?.close(); document.removeEventListener('keydown', onKey); };
  rebuild();
}

/* ---------- judge / admin ---------- */
let overview = null;
const average = r => { const v = Object.values(r || {}); return v.length ? (v.reduce((a, b) => a + b.total, 0) / v.length).toFixed(1) : ''; };

async function judge() {
  app.replaceChildren(h('div', { class:'wrap' }, 'Loading all batches…'));
  overview = await call('overview');
  const rows = overview.teams.flatMap(t => (t.projects.length ? t.projects : [null]).map(p => ({ t, p, score:p ? average(overview.reviews[`${t.batch}|${p.projectId}`]) : '' })))
    .sort((a, b) => (b.score || -1) - (a.score || -1) || a.t.batch.localeCompare(b.t.batch));
  const body = h('tbody');
  const filter = h('input', { placeholder:'Search batch, room, lead or project…', oninput:() => fill() });
  function fill() {
    const q = filter.value.toLowerCase();
    body.replaceChildren(...rows.filter(({ t, p }) => `${t.batch} ${t.room} ${t.lead} ${p?.title || ''}`.toLowerCase().includes(q)).map(({ t, p, score }) => h('tr', {},
      h('td', {}, t.batch), h('td', {}, t.lead), h('td', {}, t.room), h('td', {}, t.college),
      h('td', {}, p?.title || '—'), h('td', {}, h('span', { class:'tag ' + (p?.status || '') }, p?.status || 'not started')),
      h('td', {}, score),
      h('td', {}, p && h('a', { class:'btn', href:`#review/${t.batch}/${p.projectId}` }, 'Check design'),
        session.role === 'admin' && h('button', { onclick:async () => { const pw = prompt(`New password for batch ${t.batch} (6+ characters)`); if (!pw) return; try { await call('reset', { batch:t.batch, password:pw }); toast('Password changed'); } catch (e) { toast(e.message); } } }, 'Reset password')))));
  }
  function exportCsv() {
    const cell = v => { let x = String(v ?? ''); if (/^[=+\-@\t\r]/.test(x)) x = "'" + x; return `"${x.replace(/"/g, '""')}"`; };
    const lines = [['Batch','Team lead','Room','College','Members','Project','Status','Average score'], ...rows.map(({ t, p, score }) => [t.batch, t.lead, t.room, t.college, t.members, p?.title, p?.status, score])];
    const a = h('a', { href:URL.createObjectURL(new Blob(['﻿' + lines.map(l => l.map(cell).join(',')).join('\n')], { type:'text/csv' })), download:'hackathon-results.csv' });
    a.click();
  }
  app.replaceChildren(h('div', { class:'wrap' },
    h('h2', {}, 'Judge panel'),
    h('p', {}, `${overview.teams.length} team(s) · ${rows.filter(r => r.p?.status === 'submitted').length} submitted project(s) · ${overview.locked ? 'Submissions CLOSED' : 'Submissions open'}`),
    h('div', { class:'row', style:'margin:10px 0;flex-wrap:wrap' },
      h('button', { onclick:() => judge().catch(e => toast(e.message)) }, 'Refresh'), h('button', { onclick:exportCsv }, 'Export CSV'),
      session.role === 'admin' && h('button', { class:'danger', onclick:async () => { try { await call('lock', { locked:!overview.locked }); judge(); } catch (e) { toast(e.message); } } }, overview.locked ? 'Open submissions' : 'Close submissions')),
    filter,
    h('div', { class:'table', style:'margin-top:10px' }, h('table', {}, h('thead', {}, h('tr', {}, ['Batch','Team lead','Room','College','Project','Status','Score /100',''].map(x => h('th', {}, x)))), body))));
  fill();
}

async function review(batch, projectId) {
  overview ||= await call('overview');
  const mine = overview.reviews[`${batch}|${projectId}`]?.[session.name];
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
    else if (page === 'projects' || page === 'lab') {
      if (session?.role !== 'team') location.hash = '#login';
      else if (page === 'lab' && /^[a-z0-9_-]{1,30}$/i.test(a || '')) await lab(a);
      else await projects();
    } else if (page === 'judge' || page === 'review') {
      if (!isStaff()) location.hash = '#staff'; else if (page === 'review') await review(a, b); else await judge();
    } else home();
  } catch (e) { app.replaceChildren(h('div', { class:'wrap' }, h('div', { class:'msg bad' }, e.message), h('button', { onclick:route }, 'Try again'))); }
}
window.addEventListener('hashchange', route);
nav(); route();
const hide = () => document.getElementById('loader').classList.add('done');
window.addEventListener('load', () => setTimeout(hide, 2200));
setTimeout(hide, 6000);
})();
