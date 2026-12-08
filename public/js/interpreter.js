/* Safe Arduino (C++ subset) interpreter. It walks a syntax tree and never uses eval(),
   so uploaded student code cannot touch the web page or a judge's session. */
(function (root) {
'use strict';
class SketchError extends Error { constructor(m, line) { super(line ? `Line ${line}: ${m}` : m); this.line = line; } }

const TYPES = new Set(['void','int','long','short','float','double','bool','boolean','char','byte','word','String',
  'unsigned','signed','size_t','uint8_t','uint16_t','uint32_t','int8_t','int16_t','int32_t']);
const QUALS = new Set(['const','static','volatile','constexpr','PROGMEM','IRAM_ATTR','ICACHE_RAM_ATTR']);
const CLASSES = new Set(['DHT','Servo','LiquidCrystal','LiquidCrystal_I2C','Adafruit_SSD1306','NewPing','WiFiClient','WiFiServer',
  'MPU6050','Adafruit_ADXL345_Unified','TinyGPSPlus','SoftwareSerial','OneWire','DallasTemperature','Adafruit_BMP280','Adafruit_MLX90614',
  'MAX30105','PulseOximeter','HX711','Adafruit_Fingerprint','MFRC522','HTTPClient','WiFiClientSecure','BlynkTimer','SimpleTimer']);
const BUILTIN = ['Serial','Wire','WiFi','SPI','Serial2','ThingSpeak','Blynk'];
const PUNCT = ['<<=','>>=','...','++','--','->','::','<<','>>','<=','>=','==','!=','&&','||','+=','-=','*=','/=','%=','&=','|=','^=',
  '{','}','(',')','[',']',';',',','.','+','-','*','/','%','<','>','=','!','&','|','^','~','?',':'];
const ESC = { n:'\n', t:'\t', r:'\r', '0':'\0', '\\':'\\', '"':'"', "'":"'" };

function lex(src, line = 1) {
  const out = []; let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '\n') { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (src.startsWith('//', i)) { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (src.startsWith('/*', i)) { const e = src.indexOf('*/', i + 2); const end = e < 0 ? src.length : e + 2;
      line += src.slice(i, end).split('\n').length - 1; i = end; continue; }
    let m; const rest = src.slice(i, i + 200);
    if ((m = /^[A-Za-z_]\w*/.exec(rest))) { out.push({ k:'id', v:m[0], line }); i += m[0].length; continue; }
    if ((m = /^(0[xX][0-9a-fA-F]+|0[bB][01]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)[uUlLfF]*/.exec(rest))) {
      const t = m[1]; out.push({ k:'num', v:Number(t), float: !/^0[xXbB]/.test(t) && (/[.eE]/.test(t) || /[fF]$/.test(m[0])), line });
      i += m[0].length; continue; }
    if (c === '"' || c === "'") {
      let s = ''; i++;
      while (i < src.length && src[i] !== c) { if (src[i] === '\\') { s += ESC[src[i+1]] ?? src[i+1]; i += 2; } else if (src[i] === '\n') throw new SketchError('missing closing quote', line); else s += src[i++]; }
      if (i >= src.length) throw new SketchError('missing closing quote', line);
      i++; out.push({ k: c === '"' ? 'str' : 'chr', v:s, line }); continue;
    }
    const p = PUNCT.find(x => src.startsWith(x, i));
    if (!p) throw new SketchError(`unexpected character "${c}"`, line);
    out.push({ k:'p', v:p, line }); i += p.length;
  }
  return out;
}

function preprocess(src) {
  const macros = new Map();
  src = src.replace(/\r/g, '').replace(/\/\*[\s\S]*?\*\//g, s => s.replace(/[^\n]/g, ' '));
  const lines = src.split('\n').map((l, n) => {
    if (!/^\s*#/.test(l)) return l;
    const m = /^\s*#\s*define\s+([A-Za-z_]\w*)(\(([^)]*)\))?\s*(.*)$/.exec(l);
    if (m) macros.set(m[1], { params: m[2] ? m[3].split(',').map(s => s.trim()).filter(Boolean) : null, body: lex(m[4], n + 1) });
    return '';
  });
  let count = 0;
  function expand(toks, seen) {
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], mac = t.k === 'id' && macros.get(t.v);
      if (++count > 600000) throw new SketchError('sketch is too large', t.line);
      if (!mac || seen.has(t.v)) { out.push(t); continue; }
      let body = mac.body;
      if (mac.params) {
        if (toks[i+1]?.v !== '(') { out.push(t); continue; }
        const args = [[]]; let d = 0; i += 2;
        for (; i < toks.length; i++) { const v = toks[i].k === 'p' ? toks[i].v : null;
          if (v === '(') d++; if (v === ')') { if (!d) break; d--; }
          if (v === ',' && !d) args.push([]); else args[args.length-1].push(toks[i]); }
        body = body.flatMap(b => { const k = b.k === 'id' ? mac.params.indexOf(b.v) : -1; return k < 0 ? [b] : (args[k] || []); });
      }
      for (const x of expand(body, new Set([...seen, t.v]))) out.push({ ...x, line: t.line });
    }
    return out;
  }
  return expand(lex(lines.join('\n')), new Set());
}

/* ---------- parser ---------- */
const PREC = { '||':1,'&&':2,'|':3,'^':4,'&':5,'==':6,'!=':6,'<':7,'>':7,'<=':7,'>=':7,'<<':8,'>>':8,'+':9,'-':9,'*':10,'/':10,'%':10 };
function parse(src) {
  const toks = preprocess(src); let p = 0;
  const peek = (o = 0) => toks[p+o] || { k:'eof', v:'', line: toks.at(-1)?.line };
  const next = () => { const t = peek(); p++; return t; };
  const is = (v, o = 0) => (peek(o).k === 'p' || peek(o).k === 'id') && peek(o).v === v;
  const eat = v => is(v) ? (p++, true) : false;
  const need = v => { if (!eat(v)) throw new SketchError(`expected "${v}" before "${peek().v || 'end of file'}"`, (toks[p-1] || peek()).line); };
  const ident = () => { const t = next(); if (t.k !== 'id') throw new SketchError(`expected a name, found "${t.v}"`, t.line); return t.v; };
  const typeStart = (o = 0) => peek(o).k === 'id' && (TYPES.has(peek(o).v) || QUALS.has(peek(o).v) || CLASSES.has(peek(o).v));
  let depth = 0;
  const guard = fn => { if (++depth > 200) throw new SketchError('code is nested too deeply', peek().line); try { return fn(); } finally { depth--; } };

  function type() {
    let isConst = false; const words = [];
    while (typeStart()) { const w = next().v; if (QUALS.has(w)) { if (w.startsWith('const')) isConst = true; } else { words.push(w); if (CLASSES.has(w)) break; } }
    if (!words.length) throw new SketchError('missing type name', peek().line);
    const uns = words.includes('unsigned');
    let base = words.filter(w => w !== 'unsigned' && w !== 'signed').pop() || 'int';
    if (uns) base = 'u' + base;
    while (eat('&')) {}
    if (is('*')) { if (base !== 'char') throw new SketchError('pointers are not supported by the simulator', peek().line); next(); base = 'String'; }
    return { base, isConst };
  }
  function initializer() {
    if (!eat('{')) return assign();
    const items = []; while (!eat('}')) { items.push(guard(initializer)); if (!is('}')) need(','); }
    return { n:'list', items };
  }
  function declarators(t, firstName) {
    const decls = []; let name = firstName;
    do {
      const line = peek().line; if (name === undefined) { while (eat('*')) {} name = ident(); }
      const d = { n:'var', name, type:t.base, isConst:t.isConst, dims:[], init:null, args:null, line };
      while (eat('[')) { d.dims.push(is(']') ? null : expr()); need(']'); }
      if (eat('=')) {
        d.init = initializer();
        if (CLASSES.has(t.base) && d.init.n === 'call' && d.init.name === t.base) { d.args = d.init.args; d.init = null; }
      }
      else if (CLASSES.has(t.base) && eat('(')) { d.args = []; while (!eat(')')) { d.args.push(assign()); if (!is(')')) need(','); } }
      decls.push(d); name = undefined;
    } while (eat(','));
    need(';');
    return { n:'decl', decls, line: decls[0].line };
  }
  function statement() { return guard(() => {
    const t = peek(), line = t.line;
    if (eat('{')) { const body = []; while (!eat('}')) { if (peek().k === 'eof') throw new SketchError('missing "}"', line); body.push(statement()); } return { n:'block', body, line }; }
    if (eat(';')) return { n:'block', body:[], line };
    if (t.k === 'id') switch (t.v) {
      case 'if': { next(); need('('); const c = expr(); need(')'); const a = statement(); const b = eat('else') ? statement() : null; return { n:'if', c, a, b, line }; }
      case 'while': { next(); need('('); const c = expr(); need(')'); return { n:'while', c, body:statement(), line }; }
      case 'do': { next(); const body = statement(); need('while'); need('('); const c = expr(); need(')'); need(';'); return { n:'do', c, body, line }; }
      case 'for': { next(); need('(');
        let init = null; if (typeStart()) init = declarators(type()); else { if (!is(';')) init = { n:'expr', e:expr(), line }; need(';'); }
        const c = is(';') ? null : expr(); need(';'); const step = is(')') ? null : expr(); need(')');
        return { n:'for', init, c, step, body:statement(), line }; }
      case 'switch': { next(); need('('); const e = expr(); need(')'); need('{'); const body = [], cases = []; let def = -1;
        while (!eat('}')) { if (eat('case')) { cases.push({ v:ternary(), at:body.length }); need(':'); } else if (eat('default')) { need(':'); def = body.length; } else { if (peek().k === 'eof') throw new SketchError('missing "}"', line); body.push(statement()); } }
        return { n:'switch', e, body, cases, def, line }; }
      case 'return': { next(); const e = is(';') ? null : expr(); need(';'); return { n:'return', e, line }; }
      case 'break': next(); need(';'); return { n:'break', line };
      case 'continue': next(); need(';'); return { n:'continue', line };
      case 'struct': case 'class': case 'enum': case 'union': case 'template': throw new SketchError(`"${t.v}" is not supported by the simulator`, line);
    }
    if (typeStart() && !is('(', 1)) return declarators(type());
    const e = expr(); need(';'); return { n:'expr', e, line };
  }); }
  function expr() { let e = assign(); while (eat(',')) e = { n:'comma', a:e, b:assign(), line:e.line }; return e; }
  function assign() { return guard(() => {
    const l = ternary(), t = peek();
    if (t.k === 'p' && /^(=|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|<<=|>>=)$/.test(t.v)) {
      next(); if (l.n !== 'name' && l.n !== 'index') throw new SketchError('cannot assign to this expression', t.line);
      return { n:'assign', op:t.v.slice(0,-1), l, r:assign(), line:t.line };
    }
    return l;
  }); }
  function ternary() { const c = binary(0); if (!eat('?')) return c; const a = assign(); need(':'); return { n:'cond', c, a, b:assign(), line:c.line }; }
  function binary(min) {
    let l = unary();
    for (;;) { const t = peek(), pr = t.k === 'p' ? PREC[t.v] : undefined;
      if (pr === undefined || pr <= min) return l; next(); l = { n:'bin', op:t.v, l, r:binary(pr), line:t.line }; }
  }
  function unary() { return guard(() => {
    const t = peek();
    if (t.k === 'p' && ['!','-','+','~','++','--','&'].includes(t.v)) { next(); const a = unary();
      if (t.v === '++' || t.v === '--') return { n:'pre', op:t.v, a, line:t.line };
      return t.v === '&' ? a : { n:'un', op:t.v, a, line:t.line }; }
    if (is('(') && typeStart(1)) { next(); const ty = type(); need(')'); return { n:'cast', type:ty.base, a:unary(), line:t.line }; }
    return postfix();
  }); }
  function args() { const a = []; while (!eat(')')) { a.push(assign()); if (!is(')')) need(','); } return a; }
  function postfix() {
    let e = primary();
    for (;;) {
      const line = peek().line;
      if (eat('[')) { const i = expr(); need(']'); e = { n:'index', a:e, i, line }; }
      else if (eat('(')) { if (e.n !== 'name') throw new SketchError('this cannot be called like a function', line); e = { n:'call', name:e.name, args:args(), line }; }
      else if (eat('.')) { let m = ident(); if (e.n !== 'name') throw new SketchError('chained "." calls are not supported', line);
        while (eat('.')) m += '.' + ident();
        e = eat('(') ? { n:'method', obj:e.name, m, args:args(), line } : { n:'prop', obj:e.name, p:m, line }; }
      else if (is('++') || is('--')) e = { n:'post', op:next().v, a:e, line };
      else return e;
    }
  }
  function primary() {
    const t = next();
    if (t.k === 'num') return { n:'lit', t:t.float ? 'float' : 'int', v:t.v, line:t.line };
    if (t.k === 'chr') return { n:'lit', t:'char', v:t.v.charCodeAt(0) || 0, line:t.line };
    if (t.k === 'str') { let s = t.v; while (peek().k === 'str') s += next().v; return { n:'lit', t:'String', v:s, line:t.line }; }
    if (t.v === '(') { const e = expr(); need(')'); return e; }
    if (t.k === 'id') {
      if (t.v === 'true' || t.v === 'false') return { n:'lit', t:'bool', v:t.v === 'true' ? 1 : 0, line:t.line };
      if (t.v === 'sizeof') { need('('); const a = typeStart() ? (type(), null) : expr(); need(')'); return { n:'sizeof', a, line:t.line }; }
      if (t.v === 'F' && is('(')) { next(); const e = expr(); need(')'); return e; }
      if (TYPES.has(t.v) && eat('(')) { const a = assign(), fmt = eat(',') ? assign() : null; need(')'); return { n:'cast', type:t.v, a, fmt, line:t.line }; }
      if (eat('::')) return { n:'name', name:ident(), line:t.line };
      return { n:'name', name:t.v, line:t.line };
    }
    throw new SketchError(`unexpected "${t.v || 'end of file'}"`, t.line);
  }

  const globals = [], funcs = new Map();
  while (peek().k !== 'eof') {
    if (eat(';')) continue;
    if (is('BLYNK_WRITE') || is('BLYNK_CONNECTED')) {
      const line = peek().line, kind = next().v; need('(');
      let name = kind, params = [];
      if (kind === 'BLYNK_WRITE') { const pin = /^V?(\d{1,3})$/.exec(String(next().v)); if (!pin) throw new SketchError('use BLYNK_WRITE(V1)', line);
        name = 'BLYNK_WRITE_' + +pin[1]; params = [{ name:'param', type:'BlynkParam' }]; }
      need(')'); if (!is('{')) need('{');
      funcs.set(name, { name, type:'void', params, body:statement(), line });
      continue;
    }
    if (!typeStart()) throw new SketchError(`unknown type or statement "${peek().v}" outside a function`, peek().line);
    const ty = type(), line = peek().line, name = ident();
    if (is('(') && !CLASSES.has(ty.base)) {
      next(); const params = [];
      while (!eat(')')) { if (eat('void')) continue; const pt = type(); const pn = ident(); while (eat('[')) { if (!is(']')) expr(); need(']'); } params.push({ name:pn, type:pt.base }); if (!is(')')) need(','); }
      if (eat(';')) continue;
      if (!is('{')) need('{');
      funcs.set(name, { name, type:ty.base, params, body:statement(), line });
    } else globals.push(declarators(ty, name));
  }
  if (!funcs.has('setup') || !funcs.has('loop')) throw new SketchError('the sketch must contain both setup() and loop()');
  return { globals, funcs };
}

/* ---------- runtime ---------- */
const V = (t, v) => ({ t, v });
const INT = v => V('int', v), FLOAT = v => V('float', v), STR = v => V('String', v), BOOL = v => V('bool', v ? 1 : 0), VOID = V('void', 0);
const num = x => x.t === 'String' ? (x.v.length ? x.v.charCodeAt(0) : 0) : x.t === 'array' || x.t === 'object' ? 0 : x.v;
const truthy = x => x.t === 'String' ? true : !!num(x);
const text = (x, fmt) => {
  if (x.t === 'String') return x.v;
  if (x.t === 'char') return String.fromCharCode(x.v);
  if (x.t === 'float') return Number.isNaN(x.v) ? 'nan' : x.v.toFixed(Math.min(Math.max(fmt ?? 2, 0), 10));
  if (fmt === 16) return (x.v >>> 0).toString(16).toUpperCase();
  if (fmt === 2) return (x.v >>> 0).toString(2);
  return String(Math.trunc(x.v));
};
const limit = s => { if (s.length > 5000) throw new SketchError('text value grew too long'); return s; };

function createMachine(program, hw, opts = {}) {
  const wide = !!opts.esp, globals = new Map();
  let steps = 0, depth = 0, cells = 0, inIsr = false;
  const builtins = new Map(), isrs = new Map();
  const fits = { byte:[8,false], uint8_t:[8,false], int8_t:[8,true], char:[8,true], uint16_t:[16,false], word:[16,false], uint:[wide?32:16,false],
    int:[wide?32:16,true], int16_t:[16,true], short:[16,true], ushort:[16,false], long:[32,true], int32_t:[32,true], ulong:[32,false], uint32_t:[32,false], size_t:[32,false] };
  function coerce(type, x) {
    if (type === 'String') return STR(x.t === 'String' ? x.v : text(x));
    if (type === 'float' || type === 'double') return FLOAT(num(x));
    if (type === 'bool' || type === 'boolean') return BOOL(truthy(x));
    const f = Object.hasOwn(fits, type) ? fits[type] : null;
    if (!f) return x;
    let v = Math.trunc(num(x)); if (!Number.isFinite(v)) v = 0;
    const size = 2 ** f[0]; v = ((v % size) + size) % size; if (f[1] && v >= size / 2) v -= size;
    return V(type === 'char' ? 'char' : type === 'ulong' || type === 'uint32_t' ? 'ulong' : 'int', v);
  }
  const consts = new Map(Object.entries(Object.assign({ HIGH:1, LOW:0, INPUT:0, OUTPUT:1, INPUT_PULLUP:2, INPUT_PULLDOWN:3, DHT11:11, DHT22:22,
    DEC:10, HEX:16, BIN:2, CHANGE:1, FALLING:2, RISING:3, SERIAL_8N1:0, I2C_SPEED_STANDARD:100000, I2C_SPEED_FAST:400000,
    FINGERPRINT_OK:0, FINGERPRINT_NOFINGER:2, FINGERPRINT_NOTFOUND:9, FINGERPRINT_NOMATCH:8, WHITE:1, BLACK:0, SSD1306_WHITE:1, SSD1306_BLACK:0, SSD1306_SWITCHCAPVCC:2, WL_CONNECTED:3, LED_BUILTIN:opts.led ?? 13 }, opts.pins || {})).map(([k,v]) => [k, INT(v)]));
  consts.set('PI', FLOAT(Math.PI)); consts.set('NAN', FLOAT(NaN));
  for (const [k, v] of [['WIFI_STA', 1], ['WIFI_AP', 2], ['WIFI_AP_STA', 3], ['HTTP_CODE_OK', 200]]) consts.set(k, INT(v));
  for (let i = 0; i < 128; i++) consts.set('V' + i, INT(i));
  const handlers = new Set([...program.funcs.keys()].filter(k => k.startsWith('BLYNK_'))), timers = new Map();

  function lookup(scope, name, line) {
    for (let s = scope; s; s = s.up) { const b = s.vars.get(name); if (b) return b; }
    const g = globals.get(name); if (g) return g;
    if (consts.has(name)) return { type:'const', val:consts.get(name), isConst:true };
    if (BUILTIN.includes(name)) { if (!builtins.has(name)) builtins.set(name, { type:'obj', val:V('object', name === 'Serial2' ? hw.create(name, []) : { cls:name }) }); return builtins.get(name); }
    throw new SketchError(`"${name}" was not declared`, line);
  }
  function* makeArray(type, dims, init, scope, line) {
    const [d, ...rest] = dims;
    const items = init?.n === 'list' ? init.items : null;
    let size = d ? num(yield* ev(d, scope)) : (items ? items.length : 0);
    size = Math.max(size, items ? items.length : 0);
    cells += size; if (size < 0 || cells > 20000) throw new SketchError('array is too large', line);
    const arr = [];
    for (let i = 0; i < size; i++) {
      if (rest.length) arr.push(yield* makeArray(type, rest, items?.[i], scope, line));
      else arr.push(items?.[i] ? coerce(type, yield* ev(items[i], scope)) : coerce(type, type === 'String' ? STR('') : INT(0)));
    }
    return V('array', arr);
  }
  function* declare(node, scope, target) {
    for (const d of node.decls) {
      let val;
      if (CLASSES.has(d.type)) {
        const a = []; for (const e of d.args || []) { const v = yield* ev(e, scope); a.push(v.t === 'object' ? v.v : num(v)); }
        val = V('object', hw.create(d.type, a));
      } else if (d.dims.length) {
        if (d.type === 'char' && d.dims.length === 1 && (!d.init || d.init.n !== 'list')) { val = d.init ? coerce('String', yield* ev(d.init, scope)) : STR(''); target.set(d.name, { type:'String', val }); continue; }
        val = yield* makeArray(d.type, d.dims, d.init, scope, d.line);
      } else val = d.init ? coerce(d.type, yield* ev(d.init, scope)) : coerce(d.type, d.type === 'String' ? STR('') : INT(0));
      target.set(d.name, { type: d.dims.length ? 'array' : d.type, val, isConst:d.isConst });
    }
  }
  function* ref(node, scope) {
    if (node.n === 'name') {
      const b = lookup(scope, node.name, node.line);
      if (b.isConst) throw new SketchError(`"${node.name}" is a constant and cannot change`, node.line);
      return { get:() => b.val, set:x => (b.val = b.val.t === 'array' ? x : coerce(b.type, x)) };
    }
    if (node.n === 'index') {
      const a = yield* ev(node.a, scope), i = Math.trunc(num(yield* ev(node.i, scope)));
      if (a.t !== 'array' || i < 0 || i >= a.v.length) throw new SketchError(`array index ${i} is out of range`, node.line);
      return { get:() => a.v[i], set:x => (a.v[i] = a.v[i].t === 'array' ? x : coerce(a.v[i].t, x)) };
    }
    throw new SketchError('cannot change this value', node.line);
  }
  function arith(op, a, b, line) {
    if (a.t === 'String' || b.t === 'String') {
      if (op === '+') return STR(limit(text(a) + text(b)));
      if (op === '==') return BOOL(text(a) === text(b));
      if (op === '!=') return BOOL(text(a) !== text(b));
    }
    const x = num(a), y = num(b), fl = a.t === 'float' || b.t === 'float';
    const out = v => fl ? FLOAT(v) : V(a.t === 'ulong' || b.t === 'ulong' ? 'ulong' : 'int', a.t === 'ulong' || b.t === 'ulong' ? v >>> 0 : v);
    switch (op) {
      case '+': return out(x + y); case '-': return out(x - y); case '*': return out(x * y);
      case '/': if (!fl && y === 0) throw new SketchError('division by zero', line); return out(fl ? x / y : Math.trunc(x / y));
      case '%': if (y === 0) throw new SketchError('division by zero', line); return out(x % y);
      case '==': return BOOL(x === y); case '!=': return BOOL(x !== y);
      case '<': return BOOL(x < y); case '>': return BOOL(x > y); case '<=': return BOOL(x <= y); case '>=': return BOOL(x >= y);
      case '&': return INT(x & y); case '|': return INT(x | y); case '^': return INT(x ^ y);
      case '<<': return INT(x << y); case '>>': return INT(x >> y);
    }
    throw new SketchError(`operator ${op} is not supported`, line);
  }

  function* ev(e, scope) {
    switch (e.n) {
      case 'lit': return V(e.t, e.v);
      case 'name': return lookup(scope, e.name, e.line).val;
      case 'index': {
        const a = yield* ev(e.a, scope), i = Math.trunc(num(yield* ev(e.i, scope)));
        if (a.t === 'String') return V('char', i >= 0 && i < a.v.length ? a.v.charCodeAt(i) : 0);
        if (a.t !== 'array' || i < 0 || i >= a.v.length) throw new SketchError(`array index ${i} is out of range`, e.line);
        return a.v[i];
      }
      case 'bin': {
        const l = yield* ev(e.l, scope);
        if (e.op === '&&') return BOOL(truthy(l) && truthy(yield* ev(e.r, scope)));
        if (e.op === '||') return BOOL(truthy(l) || truthy(yield* ev(e.r, scope)));
        return arith(e.op, l, yield* ev(e.r, scope), e.line);
      }
      case 'un': { const a = yield* ev(e.a, scope);
        if (e.op === '!') return BOOL(!truthy(a)); if (e.op === '~') return INT(~num(a));
        return e.op === '-' ? V(a.t === 'float' ? 'float' : 'int', -num(a)) : a; }
      case 'pre': case 'post': {
        const r = yield* ref(e.a, scope), old = r.get(), nu = r.set(arith(e.op[0], old, INT(1), e.line));
        return e.n === 'pre' ? nu : old;
      }
      case 'assign': {
        const r = yield* ref(e.l, scope); let v = yield* ev(e.r, scope);
        if (e.op) v = arith(e.op, r.get(), v, e.line);
        return r.set(v);
      }
      case 'cond': return truthy(yield* ev(e.c, scope)) ? yield* ev(e.a, scope) : yield* ev(e.b, scope);
      case 'comma': yield* ev(e.a, scope); return yield* ev(e.b, scope);
      case 'cast': { const v = yield* ev(e.a, scope); if (e.fmt) { const f = num(yield* ev(e.fmt, scope)); return STR(text(v, f)); } return coerce(e.type, v); }
      case 'prop': {
        const o = lookup(scope, e.obj, e.line).val, r = o.t === 'object' ? hw.prop(o.v, e.p) : undefined;
        if (r === undefined) throw new SketchError(`"${e.obj}.${e.p}" is not supported`, e.line);
        return Array.isArray(r) ? V('array', r.map(INT)) : INT(r);
      }
      case 'sizeof': { if (!e.a) return INT(wide ? 4 : 2); const a = yield* ev(e.a, scope);
        if (a.t === 'array') return INT(a.v.length * (a.v[0]?.t === 'int' ? (wide ? 4 : 2) : 1));
        return INT(a.t === 'String' ? a.v.length + 1 : a.t === 'int' ? (wide ? 4 : 2) : a.t === 'char' ? 1 : 4); }
      case 'call': return yield* call(e, scope);
      case 'method': return yield* method(e, scope);
      case 'list': throw new SketchError('{ } list is only allowed when declaring an array', e.line);
    }
    throw new SketchError('unsupported expression', e.line);
  }
  function* evAll(list, scope) { const out = []; for (const a of list) out.push(yield* ev(a, scope)); return out; }

  /* runs interrupt functions for pulses that arrived since the last check */
  function* service() {
    if (inIsr) return;
    inIsr = true;
    for (const [pin, isr] of isrs) {
      const n = Math.min(hw.edges(pin, isr.mode), 500);
      for (let i = 0; i < n; i++) yield* call({ name:isr.name, args:[], line:0 }, null);
    }
    inIsr = false;
  }

  function* call(e, scope) {
    if (e.name === 'attachInterrupt') {
      const [where, fnArg, mode] = e.args;
      if (!where || fnArg?.n !== 'name' || !program.funcs.has(fnArg.name)) throw new SketchError('use attachInterrupt(digitalPinToInterrupt(pin), yourFunction, RISING)', e.line);
      const pin = num(yield* ev(where, scope)), m = mode ? num(yield* ev(mode, scope)) : 3;
      isrs.set(pin, { name:fnArg.name, mode:m }); hw.edges(pin, m);
      return VOID;
    }
    const fn = program.funcs.get(e.name);
    if (fn) {
      const a = yield* evAll(e.args, scope);
      if (a.length !== fn.params.length) throw new SketchError(`${e.name}() expects ${fn.params.length} value(s)`, e.line);
      if (++depth > 60) throw new SketchError('too much recursion', e.line);
      const s = { vars:new Map(), up:null };
      fn.params.forEach((p, i) => s.vars.set(p.name, { type:p.type, val: a[i].t === 'array' ? a[i] : coerce(p.type, a[i]) }));
      const r = yield* exec(fn.body, s); depth--;
      return r?.type === 'return' && r.val && fn.type !== 'void' ? coerce(fn.type, r.val) : VOID;
    }
    const a = yield* evAll(e.args, scope), n = i => a[i] ? num(a[i]) : 0, name = e.name;
    switch (name) {
      case 'pinMode': hw.pinMode(n(0), n(1)); return VOID;
      case 'digitalWrite': hw.digitalWrite(n(0), n(1) ? 1 : 0); return VOID;
      case 'digitalRead': return INT(hw.digitalRead(n(0)));
      case 'analogRead': return INT(hw.analogRead(n(0)));
      case 'analogWrite': case 'ledcWrite': hw.analogWrite(n(0), n(1)); return VOID;
      case 'ledcSetup': case 'ledcAttachPin': case 'ledcAttach': case 'analogReadResolution': case 'randomSeed': case 'yield': case 'noInterrupts': case 'interrupts': return VOID;
      case 'delay': yield { sleep: Math.max(0, n(0)) }; if (isrs.size) yield* service(); return VOID;
      case 'delayMicroseconds': yield { sleep: Math.max(0, n(0)) / 1000 }; return VOID;
      case 'millis': return V('ulong', Math.floor(hw.now()));
      case 'micros': return V('ulong', Math.floor(hw.now() * 1000) >>> 0);
      case 'pulseIn': return V('ulong', Math.round(hw.pulseIn(n(0), n(1))));
      case 'tone': hw.tone(n(0), n(1)); return VOID;
      case 'noTone': hw.tone(n(0), 0); return VOID;
      case 'map': { const d = n(2) - n(1); if (!d) throw new SketchError('map() input range is zero', e.line); return INT(Math.trunc((n(0)-n(1)) * (n(4)-n(3)) / d) + Math.trunc(n(3))); }
      case 'constrain': return arith('+', n(0) < n(1) ? a[1] : n(0) > n(2) ? a[2] : a[0], INT(0), e.line);
      case 'min': return n(0) < n(1) ? a[0] : a[1];
      case 'max': return n(0) > n(1) ? a[0] : a[1];
      case 'abs': return V(a[0]?.t === 'float' ? 'float' : 'int', Math.abs(n(0)));
      case 'pow': return FLOAT(n(0) ** n(1)); case 'sqrt': return FLOAT(Math.sqrt(n(0))); case 'sq': return arith('*', a[0], a[0], e.line);
      case 'sin': return FLOAT(Math.sin(n(0))); case 'cos': return FLOAT(Math.cos(n(0))); case 'log': return FLOAT(Math.log(n(0)));
      case 'round': return INT(Math.round(n(0))); case 'floor': return INT(Math.floor(n(0))); case 'ceil': return INT(Math.ceil(n(0)));
      case 'random': { const lo = a.length > 1 ? n(0) : 0, hi = a.length > 1 ? n(1) : n(0); return INT(Math.floor(lo + Math.random() * Math.max(0, hi - lo))); }
      case 'isnan': return BOOL(Number.isNaN(n(0)));
      case 'digitalPinToInterrupt': return INT(n(0));
      case 'detachInterrupt': isrs.delete(n(0)); return VOID;
      case 'checkForBeat': return BOOL(hw.beat());
    }
    throw new SketchError(`function "${name}()" is not supported by the simulator`, e.line);
  }

  /* BlynkTimer / SimpleTimer: run the sketch's own functions at intervals */
  function* timer(o, e, scope) {
    const list = timers.get(o.v) || timers.set(o.v, []).get(o.v);
    if (e.m === 'setInterval' || e.m === 'setTimeout') {
      const [every, fn] = e.args;
      if (fn?.n !== 'name' || !program.funcs.has(fn.name) || list.length >= 16) throw new SketchError('use timer.setInterval(2000L, yourFunction)', e.line);
      const ms = Math.max(10, num(yield* ev(every, scope)));
      list.push({ ms, name:fn.name, due:hw.now() + ms, once:e.m === 'setTimeout' });
      return INT(list.length - 1);
    }
    if (e.m !== 'run') throw new SketchError(`timer.${e.m}() is not supported`, e.line);
    for (const t of list) {
      if (t.done || hw.now() < t.due) continue;
      t.due = hw.now() + t.ms; t.done = t.once;
      yield* call({ name:t.name, args:[], line:e.line }, null);
    }
    return VOID;
  }
  function format(a, line) {
    let i = 1;
    return limit(text(a[0] || STR('')).replace(/%([-0]*)(\d*)(?:\.(\d+))?(?:l|h)*([diufFscxX%])/g, (all, flags, width, precision, type) => {
      if (type === '%') return '%';
      const v = a[i++]; if (!v) throw new SketchError('printf() is missing a value', line);
      let s = /[fF]/.test(type) ? num(v).toFixed(Math.min(10, precision === undefined ? 6 : +precision))
        : type === 's' ? text(v) : type === 'c' ? String.fromCharCode(num(v))
        : /[xX]/.test(type) ? (num(v) >>> 0).toString(16) : String(Math.trunc(num(v)));
      if (type === 'X') s = s.toUpperCase();
      const w = Math.min(40, +width || 0);
      return flags.includes('-') ? s.padEnd(w) : s.padStart(w, flags.includes('0') ? '0' : ' ');
    }));
  }

  function* method(e, scope) {
    const b = lookup(scope, e.obj, e.line), o = b.val;
    if (o.t === 'object' && /^(BlynkTimer|SimpleTimer)$/.test(o.v.cls)) return yield* timer(o, e, scope);
    const a = yield* evAll(e.args, scope), m = e.m;
    const n = i => a[i] ? num(a[i]) : 0;
    const printed = () => a[0] ? text(a[0], a[1] ? num(a[1]) : undefined) : '';
    if (o.t === 'String') {
      const s = o.v, arg = () => text(a[0]);
      switch (m) {
        case 'length': return INT(s.length); case 'toInt': return INT(parseInt(s, 10) || 0); case 'toFloat': return FLOAT(parseFloat(s) || 0);
        case 'charAt': return V('char', s.charCodeAt(n(0)) || 0); case 'indexOf': return INT(s.indexOf(arg(), n(1)));
        case 'substring': return STR(s.substring(n(0), a[1] ? n(1) : s.length)); case 'equals': return BOOL(s === arg());
        case 'equalsIgnoreCase': return BOOL(s.toLowerCase() === arg().toLowerCase()); case 'startsWith': return BOOL(s.startsWith(arg()));
        case 'endsWith': return BOOL(s.endsWith(arg()));
        case 'c_str': return o;
        case 'trim': b.val = STR(s.trim()); return VOID; case 'toUpperCase': b.val = STR(s.toUpperCase()); return VOID; case 'toLowerCase': b.val = STR(s.toLowerCase()); return VOID;
      }
      throw new SketchError(`String.${m}() is not supported`, e.line);
    }
    if (o.t !== 'object') throw new SketchError(`"${e.obj}" has no function "${m}"`, e.line);
    if (o.v.cls === 'Serial') {
      switch (m) {
        case 'begin': case 'flush': case 'setTimeout': return VOID;
        case 'print': hw.serial(printed()); return VOID;
        case 'println': hw.serial(printed() + '\n'); return VOID;
        case 'printf': hw.serial(format(a, e.line)); return VOID;
        case 'available': return INT(hw.serialAvailable());
        case 'read': return INT(hw.serialRead());
        case 'readString': return STR(hw.serialReadString());
        case 'readStringUntil': return STR(hw.serialReadString(text(a[0])));
        case 'parseInt': return INT(parseInt(hw.serialReadString('\n'), 10) || 0);
      }
      throw new SketchError(`Serial.${m}() is not supported`, e.line);
    }
    let r = hw.method(o.v, m, a.map(x => x.v), printed, handlers);
    if (r && r.net) r = r.done(yield { net:r.net });        // wait for the internet reply
    if (r && r.calls) {                                       // BLYNK_WRITE / BLYNK_CONNECTED
      for (const c of r.calls) {
        if (!program.funcs.has(c.name)) continue;
        const fn = program.funcs.get(c.name), inner = { vars:new Map(), up:null };
        if (fn.params.length) inner.vars.set('param', { type:'object', val:V('object', { cls:'BlynkParam', value:c.value }) });
        yield* exec(fn.body, inner);
      }
      return VOID;
    }
    if (r === undefined) throw new SketchError(`${o.v.cls}.${m}() is not supported by the simulator`, e.line);
    if (r === null) return VOID;
    return typeof r === 'string' ? STR(r) : typeof r === 'object' ? FLOAT(r.float) : INT(r);
  }

  function* exec(s, scope) {
    if (++steps % 200 === 0) yield { busy:true };
    switch (s.n) {
      case 'expr': yield* ev(s.e, scope); return null;
      case 'decl': yield* declare(s, scope, scope.vars); return null;
      case 'block': { const inner = { vars:new Map(), up:scope }; for (const x of s.body) { const r = yield* exec(x, inner); if (r) return r; } return null; }
      case 'if': if (truthy(yield* ev(s.c, scope))) return yield* exec(s.a, scope); return s.b ? yield* exec(s.b, scope) : null;
      case 'while': case 'do': case 'for': {
        const inner = { vars:new Map(), up:scope };
        if (s.init) yield* exec(s.init, inner);
        let first = s.n === 'do';
        for (;;) {
          if (++steps % 200 === 0) yield { busy:true };
          if (!first && s.c && !truthy(yield* ev(s.c, inner))) return null;
          first = false;
          const r = yield* exec(s.body, inner);
          if (r?.type === 'break') return null;
          if (r?.type === 'return') return r;
          if (s.step) yield* ev(s.step, inner);
        }
      }
      case 'switch': {
        const v = num(yield* ev(s.e, scope)), inner = { vars:new Map(), up:scope };
        let at = -1; for (const c of s.cases) if (num(yield* ev(c.v, scope)) === v) { at = c.at; break; }
        if (at < 0) at = s.def;
        if (at < 0) return null;
        for (let i = at; i < s.body.length; i++) { const r = yield* exec(s.body[i], inner); if (r?.type === 'break') return null; if (r) return r; }
        return null;
      }
      case 'return': return { type:'return', val: s.e ? yield* ev(s.e, scope) : null };
      case 'break': return { type:'break' };
      case 'continue': return { type:'continue' };
    }
    return null;
  }

  return (function* () {
    const top = { vars:globals, up:null };
    for (const g of program.globals) yield* declare(g, top, globals);
    yield* call({ name:'setup', args:[], line:0 }, top);
    yield { setupDone:true };
    for (;;) { yield* call({ name:'loop', args:[], line:0 }, top); if (isrs.size) yield* service(); yield { loopDone:true }; }
  })();
}

const api = { parse, createMachine, SketchError };
if (typeof module !== 'undefined') module.exports = api; else root.Sketch = api;
})(this);
