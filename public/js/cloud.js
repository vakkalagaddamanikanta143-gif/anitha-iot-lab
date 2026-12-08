/* Internet libraries for the simulator: HTTPClient, WiFiClient, ThingSpeak and Blynk.
   Data really is sent. The page passes each request to the lab server, which forwards it
   only to ThingSpeak and Blynk. A response is always { code, body }. */
(function (root) {
'use strict';
const CLASSES = ['HTTPClient','WiFiClient','WiFiClientSecure','ThingSpeak','Blynk','BlynkTimer','SimpleTimer','BlynkParam'];
const value = v => typeof v === 'number' ? String(+v.toFixed(5)) : String(v ?? '');
const enc = v => encodeURIComponent(value(v));
const hostOf = url => (/^https?:\/\/([^/?#:]+)/i.exec(url) || [])[1] || '';
const known = host => host === 'api.thingspeak.com' || /^([a-z0-9]{2,6}\.)?blynk\.cloud$/i.test(host);

function create({ clock, transport, wifi, log }) {
  const blynk = { token:'', host:'blynk.cloud', pins:new Map(), inbox:new Map(), polled:-1e9, polling:false, connected:false };
  let thingFields = {};

  function describe(req, res) {
    const thing = hostOf(req.url) === 'api.thingspeak.com';
    const who = thing ? 'ThingSpeak' : 'Blynk';
    const sent = decodeURIComponent((req.url.split('?')[1] || '') + (req.body ? '&' + req.body : ''))
      .split('&').filter(x => /^(field\d|v\d+|status)=/i.test(x)).join(', ');
    if (res.code < 0) return `${who}: not sent. ${res.body}`;
    if (thing && /\/update/.test(req.url)) return res.code === 200 && res.body.trim() !== '0' ? `ThingSpeak: sent ${sent} (reply ${res.body.slice(0, 40)})`
      : 'ThingSpeak: rejected. Check the Write API Key, and wait 15 seconds between sends.';
    if (res.code === 200) return `${who}: OK ${sent}`;
    return `${who}: error ${res.code} ${res.body.slice(0, 90)}${/token/i.test(res.body) ? ' Check BLYNK_AUTH_TOKEN.' : ''}`;
  }
  async function send(req, quiet) {
    let res;
    if (!wifi) res = { code:-1, body:'This board has no Wi-Fi. Use an ESP or Wi-Fi Arduino board.' };
    else if (!known(hostOf(req.url))) res = { code:-1, body:'The lab can send only to ThingSpeak and Blynk.' };
    else try { res = await transport(req); } catch (e) { res = { code:-1, body:e.message }; }
    if (!quiet || res.code !== 200) log(describe(req, res));
    return res;
  }
  const request = (url, method = 'GET', body = '', type = '') => ({ url, method, body, type });
  /* the sketch waits for the answer, like on real hardware */
  const wait = (req, done) => ({ net:() => send(req), done });

  /* Blynk writes never stop the sketch. A pin is sent at most once a second. */
  function push(pin) {
    const p = blynk.pins.get(pin), now = clock();
    if (!p.dirty || now - p.at < 1000) return;
    p.dirty = false; p.at = now; p.sent = p.value;
    send(request(`https://${blynk.host}/external/api/update?token=${enc(blynk.token)}&v${pin}=${enc(p.value)}`));
  }
  function poll(wanted) {
    if (blynk.polling || !wanted.length || !blynk.token || clock() - blynk.polled < 2000) return;
    blynk.polling = true; blynk.polled = clock();
    Promise.all(wanted.map(async pin => {
      const res = await send(request(`https://${blynk.host}/external/api/get?token=${enc(blynk.token)}&v${pin}`), true);
      if (res.code !== 200) return;
      const text = res.body.replace(/^\["|"\]$/g, '').trim(), box = blynk.inbox.get(pin) || {};
      if (text !== '' && box.value !== text) blynk.inbox.set(pin, { value:text, fresh:true });
    })).finally(() => { blynk.polling = false; });
  }

  function http(o, m, a) {
    if (m === 'begin') { o.url = a.filter(x => typeof x === 'string').pop() || ''; o.body = ''; o.type = ''; return 1; }
    if (m === 'addHeader') { if (/content-type/i.test(a[0])) o.type = String(a[1]); return null; }
    if (m === 'GET' || m === 'POST') {
      if (!o.url) return -1;
      return wait(request(o.url, m, m === 'POST' ? String(a[0] ?? '') : '', o.type), res => { o.body = res.body; return res.code; });
    }
    if (m === 'getString') return o.body || '';
    if (m === 'end' || m === 'setTimeout' || m === 'setReuse') return null;
    if (m === 'errorToString') return a[0] < 0 ? 'request failed' : 'HTTP ' + a[0];
    return undefined;
  }
  /* raw "GET /path HTTP/1.1" sketches */
  function socket(o, m, a, printed) {
    if (m === 'connect') { o.host = String(a[0]); o.out = ''; o.in = ''; o.open = wifi && known(o.host); if (!o.open) log(`${o.host}: cannot connect. Only ThingSpeak and Blynk work, on a board with Wi-Fi.`); return o.open ? 1 : 0; }
    if (m === 'print' || m === 'println' || m === 'write') { if (o.open) o.out = (o.out + printed() + (m === 'println' ? '\n' : '')).slice(0, 4000); return null; }
    if (['setInsecure','setTimeout','flush'].includes(m)) return null;
    if (m === 'connected') return o.open || o.in ? 1 : 0;
    const flush = () => {
      const found = /(GET|POST)\s+(\S+)/.exec(o.out || '');
      if (!found || !o.open) return null;
      const body = found[1] === 'POST' ? o.out.split(/\r?\n\r?\n/).slice(1).join('\n').trim() : '';
      o.out = '';
      return request(`https://${o.host}${found[2]}`, found[1], body, 'application/x-www-form-urlencoded');
    };
    const read = {
      available:() => o.in.length,
      read:() => { if (!o.in) return -1; const c = o.in.charCodeAt(0); o.in = o.in.slice(1); return c; },
      readString:() => { const all = o.in; o.in = ''; return all; },
      readStringUntil:() => { const stop = typeof a[0] === 'number' ? String.fromCharCode(a[0]) : String(a[0]); const i = o.in.indexOf(stop);
        const part = i < 0 ? o.in : o.in.slice(0, i); o.in = i < 0 ? '' : o.in.slice(i + 1); return part; },
      stop:() => { o.open = false; o.in = ''; return null; },
    };
    if (!Object.prototype.hasOwnProperty.call(read, m)) return undefined;
    const req = flush();
    if (!req) return read[m]();
    return wait(req, res => { o.in = res.code < 0 ? '' : `HTTP/1.1 ${res.code}\r\n\r\n${res.body}`; return read[m](); });
  }
  function thingspeak(m, a) {
    if (m === 'begin') return 1;
    if (m === 'setField') { thingFields['field' + a[0]] = value(a[1]); return 200; }
    if (m === 'setStatus') { thingFields.status = value(a[0]); return 200; }
    if (m !== 'writeFields' && m !== 'writeField') return undefined;
    const fields = m === 'writeField' ? { ['field' + a[1]]:value(a[2]) } : thingFields;
    const key = m === 'writeField' ? a[3] : a[1];
    thingFields = {};
    const body = new URLSearchParams({ api_key:String(key), ...fields }).toString();
    return wait(request('https://api.thingspeak.com/update', 'POST', body, 'application/x-www-form-urlencoded'),
      res => res.code === 200 && res.body.trim() === '0' ? -401 : res.code);
  }
  function blynkCall(m, a, handlers) {
    if (m === 'begin' || m === 'config') {
      blynk.token = String(a[0]); blynk.connected = wifi;
      const server = a[m === 'begin' ? 3 : 1];
      if (typeof server === 'string' && known(server)) blynk.host = server;
      log(wifi ? 'Blynk: ready' : 'Blynk: this board has no Wi-Fi. Use an ESP or Wi-Fi Arduino board.');
      return handlers.has('BLYNK_CONNECTED') ? { calls:[{ name:'BLYNK_CONNECTED' }] } : null;
    }
    if (m === 'connect') return 1;
    if (m === 'connected') return blynk.connected ? 1 : 0;
    if (m === 'virtualWrite') {
      const pin = a[0], next = a.slice(1).map(value).join(' '), p = blynk.pins.get(pin) || { at:-1e9 };
      p.value = next; p.dirty = p.dirty || next !== p.sent || clock() - p.at > 5000;
      blynk.pins.set(pin, p); push(pin);
      return null;
    }
    if (m === 'run') {
      for (const pin of blynk.pins.keys()) push(pin);
      const wanted = [...handlers].filter(n => /^BLYNK_WRITE_\d+$/.test(n)).map(n => +n.slice(12));
      poll(wanted);
      const calls = [];
      for (const pin of wanted) { const box = blynk.inbox.get(pin); if (box?.fresh) { box.fresh = false; calls.push({ name:'BLYNK_WRITE_' + pin, value:box.value }); } }
      return calls.length ? { calls } : null;
    }
    if (m === 'logEvent') { send(request(`https://${blynk.host}/external/api/logEvent?token=${enc(blynk.token)}&code=${enc(a[0])}${a[1] === undefined ? '' : '&description=' + enc(a[1])}`)); return null; }
    if (m === 'syncVirtual' || m === 'syncAll') { for (const box of blynk.inbox.values()) box.fresh = true; blynk.polled = -1e9; return null; }
    return undefined;
  }
  function param(o, m) {
    if (m === 'asInt') return parseInt(o.value, 10) || 0;
    if (m === 'asFloat' || m === 'asDouble') return { float:parseFloat(o.value) || 0 };
    if (m === 'asString' || m === 'asStr') return String(o.value);
    return undefined;
  }

  return {
    method(o, m, a, printed, handlers) {
      if (o.cls === 'HTTPClient') return http(o, m, a);
      if (o.cls === 'WiFiClient' || o.cls === 'WiFiClientSecure') { o.in ??= ''; return socket(o, m, a, printed); }
      if (o.cls === 'ThingSpeak') return thingspeak(m, a);
      if (o.cls === 'Blynk') return blynkCall(m, a, handlers);
      if (o.cls === 'BlynkParam') return param(o, m);
      return undefined;
    },
  };
}

const api = { create, CLASSES };
if (typeof module !== 'undefined') module.exports = api; else root.Cloud = api;
})(this);
