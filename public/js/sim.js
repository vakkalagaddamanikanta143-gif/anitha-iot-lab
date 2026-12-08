/* Circuit engine: turns wires into electrical nets and connects them to the running sketch. */
(function (root) {
'use strict';
const isNode = typeof module !== 'undefined';
const { BOARDS, PARTS } = isNode ? require('./parts.js') : root.Catalog;
const Sketch = isNode ? require('./interpreter.js') : root.Sketch;
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const pinsOf = p => {
  if (own(BOARDS, p.type)) return [...BOARDS[p.type].L, ...BOARDS[p.type].R];
  const d = PARTS[p.type]; return d.pins || [...(d.L || []), ...(d.R || []), ...(d.T || [])];
};
const defaults = type => Object.fromEntries(((PARTS[type] || {}).inputs || []).map(i => [i.key, i.value]));

function createCircuit(design) {
  const parts = design.parts.filter(p => own(BOARDS, p.type) || own(PARTS, p.type));
  const boards = parts.filter(p => own(BOARDS, p.type));
  const board = boards[0], B = board && BOARDS[board.type];
  const state = new Map(parts.map(p => [p.id, defaults(p.type)]));
  const view = new Map(parts.map(p => [p.id, {}]));
  const modes = new Map(), outs = new Map(), tones = new Map(), trig = new Map(), warnings = new Set();
  const byType = t => parts.filter(p => p.type === t);
  const key = (id, pin) => id + '.' + pin;
  let cache = null, serialOut = '', serialIn = '', clock = () => 0;
  const dirty = () => { cache = null; };

  const gpioName = gpio => B && Object.keys(B.gpio).find(k => B.gpio[k] === gpio);
  const boardKey = gpio => { const n = gpioName(gpio); if (!n) { warnings.add(`Pin ${gpio} does not exist on ${B.name}`); return null; } return key(board.id, n); };

  function build(dynamic) {
    const up = new Map();
    const find = k => { let r = k; while (up.has(r)) r = up.get(r); if (r !== k) up.set(k, r); return r; };
    const join = (a, b) => { const x = find(a), y = find(b); if (x !== y) up.set(x, y); };
    for (const [a, b] of design.wires) join(a, b);
    for (const p of parts) {
      const d = PARTS[p.type]; if (!d) continue;
      for (const group of d.links || []) for (const pin of group.slice(1)) join(key(p.id, group[0]), key(p.id, pin));
      if (d.switch) for (const [a, b] of d.switch(state.get(p.id))) join(key(p.id, a), key(p.id, b));
    }
    for (const [a, b] of dynamic) join(a, b);
    const nets = new Map();
    const net = k => { const r = find(k); if (!nets.has(r)) nets.set(r, { gnd:false, supply:0, gpioHi:0, gpioLo:false, an:null, dig:null }); return nets.get(r); };
    if (board) {
      for (const pin of pinsOf(board)) {
        const k = key(board.id, pin);
        if (pin.startsWith('GND')) net(k).gnd = true;
        else if (pin === '5V' || pin === 'VIN') net(k).supply = 5;
        else if (pin === '3V3') net(k).supply = Math.max(net(k).supply, 3.3);
        else { const g = B.gpio[pin];
          if (modes.get(g) === 1) { const v = tones.get(g) ? 0.5 : outs.get(g) || 0; if (v > 0) net(k).gpioHi = Math.max(net(k).gpioHi, v); else net(k).gpioLo = true; } }
      }
    }
    for (const p of byType('battery')) { net(key(p.id, '+')).supply = 9; net(key(p.id, '-')).gnd = true; }
    return { net };
  }
  const high = n => n.supply ? 1 : n.gpioHi;
  const low = n => n.gnd || n.gpioLo;

  function solve() {
    if (cache) return cache;
    let dynamic = [], g;
    for (let pass = 0; pass < 3; pass++) {
      g = build(dynamic);
      const next = [], drive = [];
      const powered = p => { const d = PARTS[p.type]; if (!d.power) return true;
        const [v, gnd] = d.power; return (!v || high(g.net(key(p.id, v))) > 0) && low(g.net(key(p.id, gnd))); };
      for (const p of parts) {
        const d = PARTS[p.type]; if (!d) continue;
        const on = powered(p); view.get(p.id).powered = on;
        if (d.relays) d.relays.forEach(([inp, com, no, nc], i) => {
          const n = g.net(key(p.id, inp)); const active = on && low(n) && !high(n);   // relay modules are active LOW
          view.get(p.id)['r' + i] = active;
          if (on) next.push([key(p.id, com), key(p.id, active ? no : nc)]);
        });
        if (p.type === 'l298n' && on) {
          [['ENA','IN1','IN2','OUT1','OUT2'], ['ENB','IN3','IN4','OUT3','OUT4']].forEach(([en, i1, i2, o1, o2]) => {
            const e = g.net(key(p.id, en)); const speed = e.gpioLo ? 0 : e.gpioHi || 1;   // enable jumper fitted when unconnected
            for (const [i, o] of [[i1, o1], [i2, o2]]) drive.push([key(p.id, o), speed ? high(g.net(key(p.id, i))) * speed : 0]);
          });
        }
      }
      for (const [k, v] of drive) { const n = g.net(k); if (v > 0) n.gpioHi = Math.max(n.gpioHi, v); else n.gpioLo = true; }
      dynamic = next;
      if (pass === 2) {
        const vref = B && B.esp ? 3.3 : 5;
        for (const p of parts) {
          const d = PARTS[p.type]; if (!d || !d.out || !view.get(p.id).powered) continue;
          for (const [pin, sig] of Object.entries(d.out(state.get(p.id), vref))) {
            const n = g.net(key(p.id, pin));
            if (sig.an !== undefined) n.an = Math.min(1, Math.max(0, sig.an));
            if (sig.dig !== undefined) n.dig = sig.dig;
          }
        }
      }
    }
    cache = g; updateVisuals(g); return g;
  }

  function updateVisuals(g) {
    const n = (p, pin) => g.net(key(p.id, pin));
    const across = (p, a, b) => low(n(p, b)) ? high(n(p, a)) : 0;
    for (const p of parts) {
      const v = view.get(p.id);
      if (p.type === 'led') v.level = across(p, 'A', 'K');
      if (p.type === 'rgb') v.rgb = ['R','G','B'].map(c => across(p, c, 'GND'));
      if (p.type === 'buzzer' || p.type === 'pump' || p.type === 'fan') v.level = across(p, '+', '-');
      if (p.type === 'bulb') v.level = across(p, 'L', 'N');
      if (p.type === 'motor') v.level = across(p, 'A', 'B') - across(p, 'B', 'A');
    }
  }

  function staticCheck() {
    const errors = [], notes = [];
    if (!board) errors.push('Add a controller board (UNO, Nano, NodeMCU or ESP32).');
    if (boards.length > 1) errors.push('Use only one controller board in a project.');
    if (!design.wires.length) errors.push('Connect your components with wires.');
    const g = build([]);
    const keys = parts.flatMap(p => pinsOf(p).map(pin => key(p.id, pin)));
    if (keys.some(k => { const n = g.net(k); return n.gnd && n.supply; })) errors.push('Short circuit: a power pin is connected directly to GND.');
    const wired = new Set(design.wires.flat().map(k => k.split('.')[0]));
    for (const p of parts) {
      if (own(BOARDS, p.type) || p.type === 'breadboard') continue;
      const d = PARTS[p.type];
      if (!wired.has(p.id)) { notes.push(`${d.name} is not wired.`); continue; }
      if (d.power) { const [v, gnd] = d.power;
        if (!low(g.net(key(p.id, gnd))) || (v && !high(g.net(key(p.id, v))))) notes.push(`${d.name}: check ${[v, gnd].filter(Boolean).join(' and ')} power wiring.`); }
    }
    return { errors, notes };
  }

  const findOn = (type, pin, gpio) => { const k = boardKey(gpio); if (!k) return null; const g = solve(), n = g.net(k);
    return byType(type).find(p => g.net(key(p.id, pin)) === n) || null; };
  const i2cOk = (p) => { const g = solve(); const [sda, scl] = B.i2c;
    return g.net(key(p.id, 'SDA')) === g.net(boardKey(sda)) && g.net(key(p.id, 'SCL')) === g.net(boardKey(scl)) && view.get(p.id).powered; };

  const blank = (c, r) => Array.from({ length:r }, () => ' '.repeat(c));
  function screenFor(obj) {
    if (obj.cls === 'LiquidCrystal') {
      const a = obj.args, pins = a.length >= 7 ? [a[0], a[2], a[3], a[4], a[5], a[6]] : a;
      const names = ['RS','E','D4','D5','D6','D7'];
      const g = solve();
      const p = byType('lcd').find(p => view.get(p.id).powered && names.every((nm, i) => { const k = boardKey(pins[i]); return k && g.net(key(p.id, nm)) === g.net(k); }));
      if (!p) warnings.add('LCD shows nothing: match RS, E, D4-D7 wiring with LiquidCrystal(...) and power VDD/VSS.');
      else if (!low(g.net(key(p.id, 'RW')))) warnings.add('LCD: connect RW to GND.');
      return p;
    }
    const type = obj.cls === 'Adafruit_SSD1306' ? 'oled' : 'lcdi2c';
    const p = byType(type).find(i2cOk);
    if (!p) warnings.add(`${PARTS[type].name}: wire SDA to ${gpioName(B.i2c[0])}, SCL to ${gpioName(B.i2c[1])}, and power it.`);
    return p;
  }
  function write(obj, s) {
    for (const ch of s) {
      if (ch === '\n') { obj.y++; obj.x = 0; continue; }
      if (ch === '\r') continue;
      if (obj.y >= 0 && obj.y < obj.rows.length && obj.x >= 0 && obj.x < obj.cols) obj.rows[obj.y] = obj.rows[obj.y].slice(0, obj.x) + ch + obj.rows[obj.y].slice(obj.x + 1);
      obj.x++;
    }
  }

  const hw = {
    now:() => clock(),
    pinMode(g, m) { if (!boardKey(g)) return; if (B.esp && board.type === 'esp32' && m === 1 && [34,35,36,39].includes(g)) warnings.add(`GPIO${g} is input only on ESP32.`); modes.set(g, m); dirty(); },
    digitalWrite(g, v) { if (!boardKey(g)) return; if (modes.get(g) !== 1) { warnings.add(`Set pinMode(${gpioName(g)}, OUTPUT) before digitalWrite.`); return; }
      if (v) trig.set(g, true); outs.set(g, v); tones.delete(g); dirty(); },
    analogWrite(g, v) { if (!boardKey(g)) return; modes.set(g, 1); const max = board.type === 'nodemcu' && v > 255 ? 1023 : 255; if (v) trig.set(g, true); outs.set(g, Math.min(1, Math.max(0, v / max))); dirty(); },
    tone(g, f) { if (!boardKey(g)) return; modes.set(g, 1); if (f > 0) tones.set(g, f); else { tones.delete(g); outs.set(g, 0); } dirty(); },
    digitalRead(g) {
      const k = boardKey(g); if (!k) return 0;
      if (modes.get(g) === 1) return outs.get(g) > 0 ? 1 : 0;
      const n = solve().net(k);
      if (n.dig !== null) return n.dig;
      if (n.gnd || n.gpioLo) return 0;
      if (high(n)) return 1;
      return modes.get(g) === 2 ? 1 : 0;
    },
    analogRead(pin) {
      if (!B) return 0;
      const g = (board.type === 'uno' || board.type === 'nano') && pin < 8 ? 14 + pin : pin;
      const k = boardKey(g); if (!k) return 0;
      if (!B.adc.includes(g)) { warnings.add(`${gpioName(g)} is not an analog input.`); return 0; }
      const n = solve().net(k);
      const level = n.an !== null ? n.an : n.dig !== null ? n.dig : n.gnd ? 0 : high(n) ? 1 : 0;
      return Math.round(level * B.adcMax);
    },
    pulseIn(g) {
      const p = findOn('ultrasonic', 'ECHO', g);
      if (!p || !view.get(p.id).powered) { warnings.add('Ultrasonic: check ECHO pin and power wiring.'); return 0; }
      const net = solve().net(key(p.id, 'TRIG'));
      const sent = [...trig.keys()].some(t => solve().net(boardKey(t)) === net);
      if (!sent) { warnings.add('Ultrasonic: send a HIGH pulse on TRIG before pulseIn().'); return 0; }
      return state.get(p.id).cm * 2 / 0.0343;
    },
    serial(s) { serialOut = (serialOut + s).slice(-6000); },
    serialAvailable:() => serialIn.length,
    serialRead() { if (!serialIn) return -1; const c = serialIn.charCodeAt(0); serialIn = serialIn.slice(1); return c; },
    serialReadString(end) { const i = end ? serialIn.indexOf(end) : -1; const s = i < 0 ? serialIn : serialIn.slice(0, i); serialIn = i < 0 ? '' : serialIn.slice(i + 1); return s; },
    create(cls, args) {
      const o = { cls, args, x:0, y:0 };
      if (cls === 'Adafruit_SSD1306') { o.cols = 21; o.rows = blank(21, 8); }
      else { o.cols = 16; o.rows = blank(16, 2); if (cls === 'LiquidCrystal_I2C') { o.cols = args[1] === 20 ? 20 : 16; o.rows = blank(o.cols, args[2] === 4 ? 4 : 2); } }
      return o;
    },
    method(o, m, a, printed) {
      if (o.cls === 'WiFi') {
        if (['begin','mode','disconnect','softAP'].includes(m)) return null;
        if (m === 'status') return 3;
        if (m === 'localIP' || m === 'softAPIP') return '192.168.1.50 (simulated)';
        return undefined;
      }
      if (o.cls === 'Wire') return ['begin','setClock'].includes(m) ? null : undefined;
      if (o.cls === 'DHT') {
        if (m === 'begin') return null;
        if (m === 'readTemperature' || m === 'readHumidity') {
          const p = findOn('dht11', 'DATA', o.args[0]);
          if (!p || !view.get(p.id).powered) { warnings.add('DHT11: check DATA pin and power wiring.'); return { float:NaN }; }
          const s = state.get(p.id);
          return { float: m === 'readHumidity' ? s.h : a[0] ? s.t * 9 / 5 + 32 : s.t };
        }
        return undefined;
      }
      if (o.cls === 'NewPing') {
        if (m !== 'ping_cm') return undefined;
        const p = findOn('ultrasonic', 'ECHO', o.args[1]);
        return p && view.get(p.id).powered && findOn('ultrasonic', 'TRIG', o.args[0]) === p ? state.get(p.id).cm : 0;
      }
      if (o.cls === 'Servo') {
        if (m === 'attach') { o.pin = a[0]; return null; }
        if (m === 'detach') { o.pin = undefined; return null; }
        if (m === 'read') return o.angle || 0;
        if (m === 'write') {
          o.angle = Math.min(180, Math.max(0, Math.round(a[0])));
          const p = o.pin === undefined ? null : findOn('servo', 'SIG', o.pin);
          if (p && view.get(p.id).powered) view.get(p.id).angle = o.angle; else warnings.add('Servo: call attach(pin) and check SIG, VCC, GND wiring.');
          return null;
        }
        return undefined;
      }
      if (o.cls === 'LiquidCrystal' || o.cls === 'LiquidCrystal_I2C' || o.cls === 'Adafruit_SSD1306') {
        const oled = o.cls === 'Adafruit_SSD1306';
        const show = () => { const p = screenFor(o); if (p) view.get(p.id).rows = o.rows.slice(); };
        switch (m) {
          case 'begin': case 'init': if (!oled) show(); else screenFor(o); return oled ? 1 : null;
          case 'backlight': case 'noBacklight': case 'setBacklight': case 'cursor': case 'noCursor': case 'blink': case 'noBlink': case 'createChar': case 'noDisplay': case 'setTextSize': case 'setTextColor': return null;
          case 'clear': case 'clearDisplay': o.rows = o.rows.map(() => ' '.repeat(o.cols)); o.x = o.y = 0; if (!oled) show(); return null;
          case 'home': o.x = o.y = 0; return null;
          case 'setCursor': o.x = Math.trunc(oled ? a[0] / 6 : a[0]); o.y = Math.trunc(oled ? a[1] / 8 : a[1]); return null;
          case 'print': write(o, printed()); if (!oled) show(); return null;
          case 'println': write(o, printed() + '\n'); if (!oled) show(); return null;
          case 'write': write(o, String.fromCharCode(a[0] < 32 ? 42 : a[0])); if (!oled) show(); return null;
          case 'display': show(); return null;
        }
      }
      return undefined;
    },
  };

  return {
    board, B, hw, parts, warnings, staticCheck, view,
    state, setInput(id, k, v) { state.get(id)[k] = v; dirty(); },
    refresh:() => { solve(); return view; },
    serial:() => serialOut, send(s) { serialIn += s; }, setClock(fn) { clock = fn; },
  };
}

/* Runs a sketch on a circuit. Call step(nowMs) repeatedly (the browser does this every frame). */
function createRunner(code, design) {
  const circuit = createCircuit(design);
  const { errors } = circuit.staticCheck();
  if (errors.length) throw new Sketch.SketchError(errors[0]);
  if (!code || !code.trim()) throw new Sketch.SketchError('Upload your .ino code first.');
  const program = Sketch.parse(code);
  const B = circuit.B;
  const machine = Sketch.createMachine(program, circuit.hw, { esp:!!B.esp, led:B.led, pins:B.names });
  let time = 0, wake = 0, setup = false, loops = 0, error = null;
  circuit.setClock(() => time);
  return {
    circuit,
    get passed() { return !error && setup && (loops >= 2 || time >= 3000); },
    get error() { return error; }, get time() { return time; },
    step(now) {
      if (error) return;
      time = Math.max(time, now);
      if (time < wake) return;
      try {
        for (let slice = 0; slice < 300; slice++) {
          const r = machine.next().value;
          if (r.setupDone) setup = true;
          if (r.loopDone) { loops++; time += 0.01; if (slice > 100) break; }
          if (r.sleep !== undefined) {
            wake = Math.max(wake, time - 50) + r.sleep;   // keeps timing accurate between frames
            if (wake > time) { if (wake - time < 0.5) { time = wake; continue; } break; }
          }
        }
      } catch (e) { error = e instanceof Sketch.SketchError ? e.message : 'Simulator error: ' + e.message; }
    },
  };
}

const api = { createCircuit, createRunner, pinsOf };
if (isNode) module.exports = api; else root.Sim = api;
})(this);
