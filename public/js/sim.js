/* Circuit engine: turns wires into electrical nets and connects them to the running sketch. */
(function (root) {
'use strict';
const isNode = typeof module !== 'undefined';
const { BOARDS, PARTS, SPI_PINS } = isNode ? require('./parts.js') : root.Catalog;
const Sketch = isNode ? require('./interpreter.js') : root.Sketch;
const Cloud = isNode ? require('./cloud.js') : root.Cloud;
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
  const edgeMemo = new Map(), beats = { last:0 };
  let samples = 0;
  const live = v => typeof v === 'function' ? v(clock() + samples * 0.1) : v;   // time-varying signals
  const clamp = v => Math.min(1, Math.max(0, v));
  const powered = type => { solve(); return byType(type).find(p => view.get(p.id).powered) || null; };
  const wiredTo = (p, pin, gpio) => { const k = boardKey(gpio); return !!k && solve().net(key(p.id, pin)) === solve().net(k); };
  const need = (p, what) => { if (!p) warnings.add(what); return p; };
  const onI2c = type => need(byType(type).find(i2cOk), `${PARTS[type].name}: wire SDA to ${gpioName(B.i2c[0])}, SCL to ${gpioName(B.i2c[1])}, and power it.`);
  const onData = (type, gpio) => { const p = findOn(type, 'DATA', gpio); return p && view.get(p.id).powered ? p : need(null, `${PARTS[type].name}: check DATA pin and power wiring.`); };
  /* serial modules: TX of the module must reach the RX pin given in the code */
  const serialDevice = (type, port) => port && port.rx !== undefined ? byType(type).find(p => wiredTo(p, 'TX', port.rx) && view.get(p.id).powered) || null : null;
  const spiOk = (p, ss, rst) => { const [sck, mosi, miso] = SPI_PINS[board.type]; solve();
    return view.get(p.id).powered && wiredTo(p, 'SCK', sck) && wiredTo(p, 'MOSI', mosi) && wiredTo(p, 'MISO', miso) && wiredTo(p, 'SDA', ss) && wiredTo(p, 'RST', rst); };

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
    const net = k => { const r = find(k); if (!nets.has(r)) nets.set(r, { gnd:false, supply:0, gpioHi:0, gpioLo:false, an:null, dig:null, hz:0 }); return nets.get(r); };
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
    for (const p of byType('battery')) { net(key(p.id, '+')).supply = p.volts || 12; net(key(p.id, '-')).gnd = true; }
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
            if (sig.an !== undefined) n.an = sig.an;
            if (sig.dig !== undefined) n.dig = sig.dig;
            if (sig.hz !== undefined) n.hz = sig.hz;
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
      if (p.type === 'pump' || p.type === 'fan') v.volts = v.level > 0 ? n(p, '+').supply : 0;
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
      if (board && (p.type === 'fan' || p.type === 'pump') && pinsOf(board).some(pin => !pin.startsWith('GND') && g.net(key(board.id, pin)) === g.net(key(p.id, '+'))))
        notes.push(`${d.name}: do not power it from the board. Use External Supply + to relay COM, then relay NO to ${d.name} +.`);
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

  const cloudLog = [];
  let transport = async () => ({ code:-1, body:'No internet connection here.' }), library = null;
  const net = () => library ||= Cloud.create({ clock:() => clock(), wifi:!!B?.esp, transport:req => transport(req),
    log:line => { cloudLog.push(line); if (cloudLog.length > 30) cloudLog.shift(); } });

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
      if (n.dig !== null) return live(n.dig) ? 1 : 0;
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
      samples++;
      const level = n.an !== null ? clamp(live(n.an)) : n.dig !== null ? (live(n.dig) ? 1 : 0) : n.gnd ? 0 : high(n) ? 1 : 0;
      return Math.round(level * B.adcMax);
    },
    /* number of interrupt edges on a pin since the previous call */
    edges(g, mode) {
      const k = boardKey(g); if (!k) return 0;
      const n = solve().net(k), now = clock(), memo = edgeMemo.get(g), level = hw.digitalRead(g);
      if (n.hz) {
        const before = memo || { time:now, part:0 }, total = before.part + (now - before.time) * n.hz / 1000;
        edgeMemo.set(g, { time:now, part:total % 1, level });
        return Math.floor(total) * (mode === 1 ? 2 : 1);
      }
      edgeMemo.set(g, { time:now, part:0, level });
      if (!memo || memo.level === level) return 0;
      return mode === 1 || (mode === 3 && level) || (mode === 2 && !level) ? 1 : 0;
    },
    beat() {
      const p = powered('max30102'); if (!p) return 0;
      const s = state.get(p.id), gap = 60000 / s.bpm;
      if (!s.on || clock() - beats.last < gap) return 0;
      beats.last = clock() - beats.last > 2 * gap ? clock() : beats.last + gap;
      return 1;
    },
    pulseIn(g) {
      const c = findOn('tcs3200', 'OUT', g);
      if (c && view.get(c.id).powered) {
        const s = state.get(c.id), s2 = high(solve().net(key(c.id, 'S2'))) > 0, s3 = high(solve().net(key(c.id, 'S3'))) > 0;
        const value = !s2 && !s3 ? s.r : s2 && s3 ? s.g : !s2 && s3 ? s.b : Math.max(s.r, s.g, s.b);
        return Math.round(275 - value * 250 / 255);   // brighter colour = shorter pulse
      }
      const f = findOn('flow', 'OUT', g);
      if (f && view.get(f.id).powered) { const hz = state.get(f.id).lpm * 7.5; return hz ? 500000 / hz : 0; }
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
      if (cls === 'SoftwareSerial') o.rx = args[0];
      if (cls === 'Serial2') o.rx = board && board.type === 'esp32' ? 16 : undefined;
      if (cls === 'Adafruit_SSD1306') { o.cols = 21; o.rows = blank(21, 8); }
      else { o.cols = 16; o.rows = blank(16, 2); if (cls === 'LiquidCrystal_I2C') { o.cols = args[1] === 20 ? 20 : 16; o.rows = blank(o.cols, args[2] === 4 ? 4 : 2); } }
      return o;
    },
    prop(o, name) {
      if (o.cls === 'Adafruit_Fingerprint') { if (name === 'fingerID') return o.fingerID || 0; if (name === 'confidence') return o.confidence || 0; }
      if (o.cls === 'MFRC522') { if (name === 'uid.size') return 4; if (name === 'uid.uidByte') return o.uid || [0, 0, 0, 0]; }
      return undefined;
    },
    method(o, m, a, printed, handlers) {
      if (Cloud.CLASSES.includes(o.cls)) return net().method(o, m, a, printed, handlers);
      if (o.cls === 'SPI') return ['begin','setClockDivider'].includes(m) ? null : undefined;
      if (o.cls === 'SoftwareSerial' || o.cls === 'Serial2') {
        if (m === 'begin') { if (o.cls === 'Serial2' && a.length >= 4) o.rx = a[2]; return null; }
        if (['listen','print','println','write','flush'].includes(m)) return null;
        const gps = serialDevice('gps', o);
        if (gps && clock() - (o.burst ?? -1000) >= 1000) { o.burst = clock(); o.pending = 8; }
        if (m === 'available') return gps ? o.pending || 0 : 0;
        if (m === 'read') { if (!gps || !o.pending) return -1; o.pending--; return 36; }
        return undefined;
      }
      if (o.cls === 'TinyGPSPlus') {
        if (m === 'encode') { if (a[0] === 36) o.fix = true; return 1; }
        const p = o.fix ? powered('gps') : null, s = p && state.get(p.id);
        if (m === 'location.isValid' || m === 'location.isUpdated') return s ? 1 : 0;
        const values = { 'location.lat':s?.lat, 'location.lng':s?.lng, 'speed.kmph':s?.kmph, 'altitude.meters':s ? 23 : 0 };
        if (own(values, m)) return { float:values[m] || 0 };
        if (m === 'satellites.value') return s ? 8 : 0;
        return undefined;
      }
      if (o.cls === 'OneWire') return undefined;
      if (o.cls === 'DallasTemperature') {
        if (m === 'begin' || m === 'requestTemperatures') return null;
        if (m === 'getTempCByIndex' || m === 'getTempFByIndex') {
          const p = onData('ds18b20', o.args[0]?.args?.[0]);
          const c = p ? state.get(p.id).t : -127;
          return { float:m === 'getTempFByIndex' ? c * 9 / 5 + 32 : c };
        }
        return undefined;
      }
      if (o.cls === 'Adafruit_BMP280') {
        const p = onI2c('bmp280'), s = p && state.get(p.id);
        if (m === 'begin') return p ? 1 : 0;
        if (m === 'readTemperature') return { float:s ? s.t : NaN };
        if (m === 'readPressure') return { float:s ? s.hpa * 100 : NaN };
        if (m === 'readAltitude') return { float:s ? 44330 * (1 - (s.hpa / (a[0] || 1013.25)) ** 0.1903) : NaN };
        return undefined;
      }
      if (o.cls === 'Adafruit_MLX90614') {
        const p = onI2c('mlx90614'), s = p && state.get(p.id);
        if (m === 'begin') return p ? 1 : 0;
        const c = m.startsWith('readObjectTemp') ? s?.obj : m.startsWith('readAmbientTemp') ? s?.amb : undefined;
        if (!/^read(Object|Ambient)Temp[CF]$/.test(m)) return undefined;
        return { float:s ? (m.endsWith('F') ? c * 9 / 5 + 32 : c) : NaN };
      }
      if (o.cls === 'MPU6050') {
        if (['initialize','update','calcOffsets','calcGyroOffsets','setAccelerometerRange','setGyroRange'].includes(m)) { onI2c('mpu6050'); return null; }
        const p = onI2c('mpu6050');
        if (m === 'begin') return p ? 0 : 1;
        if (m === 'testConnection') return p ? 1 : 0;
        const s = p ? state.get(p.id) : { ax:0, ay:0, gz:0 };
        const x = Math.sin(s.ax * Math.PI / 180), y = Math.sin(s.ay * Math.PI / 180), z = p ? Math.sqrt(Math.max(0, 1 - x * x - y * y)) : 0;
        const raw = { getAccelerationX:x * 16384, getAccelerationY:y * 16384, getAccelerationZ:z * 16384, getRotationX:0, getRotationY:0, getRotationZ:s.gz * 131 };
        if (own(raw, m)) return Math.round(raw[m]);
        const unit = { getAccX:x, getAccY:y, getAccZ:z, getGyroX:0, getGyroY:0, getGyroZ:s.gz, getAngleX:s.ax, getAngleY:s.ay, getAngleZ:0, getTemp:28 };
        return own(unit, m) ? { float:unit[m] } : undefined;
      }
      if (o.cls === 'Adafruit_ADXL345_Unified') {
        const p = onI2c('adxl345');
        if (m === 'begin') return p ? 1 : 0;
        if (m === 'setRange' || m === 'setDataRate') return null;
        const s = p ? state.get(p.id) : null;
        const x = s ? Math.sin(s.ax * Math.PI / 180) : 0, y = s ? Math.sin(s.ay * Math.PI / 180) : 0, z = s ? Math.sqrt(Math.max(0, 1 - x * x - y * y)) : 0;
        const raw = { getX:x, getY:y, getZ:z };
        return own(raw, m) ? Math.round(raw[m] * 256) : undefined;
      }
      if (o.cls === 'MAX30105' || o.cls === 'PulseOximeter') {
        const p = onI2c('max30102'), s = p && state.get(p.id);
        if (m === 'begin') return p ? 1 : 0;
        if (['setup','update','setPulseAmplitudeRed','setPulseAmplitudeGreen','setPulseAmplitudeIR','setIRLedCurrent'].includes(m)) return null;
        if (m === 'getIR') return s && s.on ? 110000 : 800;
        if (m === 'getRed') return s && s.on ? 90000 : 700;
        if (m === 'getHeartRate') return { float:s && s.on ? s.bpm : 0 };
        if (m === 'getSpO2') return s && s.on ? s.spo2 : 0;
        return undefined;
      }
      if (o.cls === 'HX711') {
        if (m === 'begin') { o.dt = a[0]; o.sck = a[1]; return null; }
        const p = o.dt === undefined ? null : findOn('hx711', 'DT', o.dt);
        const ok = p && view.get(p.id).powered && wiredTo(p, 'SCK', o.sck);
        if (!ok) warnings.add('HX711: call begin(DT, SCK) and check those wires and power.');
        const raw = ok ? Math.round(8000 + state.get(p.id).g * 420) : 0;
        if (m === 'set_scale') { o.scale = a[0] || 1; return null; }
        if (m === 'tare') { o.offset = raw; return null; }
        if (m === 'set_offset') { o.offset = a[0]; return null; }
        if (m === 'power_down' || m === 'power_up') return null;
        if (m === 'is_ready') return ok ? 1 : 0;
        if (m === 'read' || m === 'read_average') return raw;
        if (m === 'get_value') return { float:raw - (o.offset || 0) };
        if (m === 'get_units') return { float:ok ? (raw - (o.offset || 0)) / (o.scale || 1) : 0 };
        return undefined;
      }
      if (o.cls === 'Adafruit_Fingerprint') {
        const p = need(serialDevice('fingerprint', o.args[0]), 'Fingerprint: wire its TX to the RX pin of your SoftwareSerial / Serial2, and power it.');
        const s = p && state.get(p.id);
        if (m === 'begin') return null;
        if (m === 'verifyPassword') return p ? 1 : 0;
        if (m === 'getImage') return s && s.on ? 0 : 2;
        if (m === 'image2Tz') return s ? 0 : 2;
        if (m === 'fingerSearch' || m === 'fingerFastSearch') {
          if (!s || !s.known) return 9;
          o.fingerID = s.id; o.confidence = 120; return 0;
        }
        return undefined;
      }
      if (o.cls === 'MFRC522') {
        const p = need(byType('rfid').find(q => spiOk(q, o.args[0], o.args[1])), 'RC522: check SDA(SS), RST, SCK, MOSI, MISO and 3.3V wiring.');
        const s = p && state.get(p.id);
        if (['PCD_Init','PICC_HaltA','PCD_StopCrypto1','PCD_DumpVersionToSerial'].includes(m)) return null;
        if (m === 'PICC_IsNewCardPresent') {
          if (!s || !s.on) { o.seen = 0; return 0; }
          if (o.seen === s.card) return 0;
          o.seen = s.card; return 1;
        }
        if (m === 'PICC_ReadCardSerial') {
          if (!s || !s.on) return 0;
          o.uid = [[0xDE,0xAD,0xBE,0xEF], [0x12,0x34,0x56,0x78], [0xA1,0xB2,0xC3,0xD4]][s.card - 1]; return 1;
        }
        return undefined;
      }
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
          const p = findOn('dht11', 'DATA', o.args[0]) || findOn('dht22', 'DATA', o.args[0]);
          if (!p || !view.get(p.id).powered) { warnings.add('DHT: check DATA pin and power wiring.'); return { float:NaN }; }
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
    cloudLog, setTransport(fn) { transport = fn; },
  };
}

/* Runs a sketch on a circuit. Call step(nowMs) repeatedly (the browser does this every frame). */
function createRunner(code, design, options = {}) {
  const circuit = createCircuit(design);
  if (options.transport) circuit.setTransport(options.transport);
  const { errors } = circuit.staticCheck();
  if (errors.length) throw new Sketch.SketchError(errors[0]);
  if (!code || !code.trim()) throw new Sketch.SketchError('Upload your .ino code first.');
  const program = Sketch.parse(code);
  const B = circuit.B;
  const machine = Sketch.createMachine(program, circuit.hw, { esp:!!B.esp, led:B.led, pins:B.names });
  let time = 1, wake = 0, setup = false, loops = 0, error = null, waiting = false, reply;   // like real boards, millis() is never 0 after boot
  circuit.setClock(() => time);
  return {
    circuit,
    get passed() { return !error && setup && (loops >= 2 || time >= 3000); },
    get error() { return error; }, get time() { return time; },
    step(now) {
      if (error) return;
      time = Math.max(time, now);
      if (waiting || time < wake) return;
      try {
        for (let slice = 0; slice < 300; slice++) {
          const r = machine.next(reply).value;
          reply = undefined;
          if (r.net) {            // pause the sketch until the server answers
            waiting = true;
            r.net().then(res => { reply = res; waiting = false; });
            break;
          }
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
