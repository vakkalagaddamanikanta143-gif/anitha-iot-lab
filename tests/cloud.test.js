// Internet libraries, with a fake ThingSpeak/Blynk so nothing leaves this computer.
const assert = require('assert'), fs = require('fs'), path = require('path');
const { createRunner } = require('../public/js/sim.js');
const code = f => fs.readFileSync(path.join(__dirname, '..', 'examples', f), 'utf8');
const design = (board, wires) => ({ parts:Object.entries({ b:board, t:'dht11', l:'led' }).map(([id, type]) => ({ id, type, x:0, y:0 })), wires:wires.map(w => w.split(' ')) });
const esp = design('esp32', ['t.VCC b.3V3', 't.DATA b.G4', 't.GND b.GND', 'b.G2 l.A', 'l.K b.GND']);
async function go(sketch, answer, ms, circuit = esp) {
  const sent = [];
  const r = createRunner(sketch, circuit, { transport:async q => { sent.push(q); return answer(q); } });
  for (let t = 0; t <= ms; t += 50) { r.step(t); await new Promise(setImmediate); }
  assert.strictEqual(r.error, null, r.error);
  return { r, sent, serial:r.circuit.serial(), log:r.circuit.cloudLog.join('\n') };
}
const ok = body => () => ({ code:200, body });
const wrap = (head, body) => `${head}\nvoid setup(){ Serial.begin(115200); }\nvoid loop(){ ${body} delay(20000); }`;

(async () => {
  let x = await go(code('6_esp32_dht11_thingspeak.ino'), ok('7'), 25000);
  assert(x.sent[0].url.includes('api_key=YOUR_WRITE_API_KEY&field1=29.0&field2=65.0'), x.sent[0].url);
  assert.strictEqual(x.sent.length, 2); assert(x.serial.includes('Entry number: 7')); assert(x.log.includes('ThingSpeak: sent'));
  x = await go(code('6_esp32_dht11_thingspeak.ino'), ok('0'), 2000);
  assert(x.serial.includes('Send failed') && x.log.includes('Check the Write API Key'));
  console.log('PASS ThingSpeak with HTTPClient');

  x = await go(wrap('#include <ThingSpeak.h>\nWiFiClient client; unsigned long ch = 12; const char* key = "K";',
    'ThingSpeak.setField(1, 30.5); ThingSpeak.setField(2, 7); int c = ThingSpeak.writeFields(ch, key); Serial.println(c);'), ok('3'), 1000);
  assert.strictEqual(x.sent[0].body, 'api_key=K&field1=30.5&field2=7'); assert(x.serial.startsWith('200'));
  console.log('PASS ThingSpeak library');

  x = await go(wrap('WiFiClient client; const char* host = "api.thingspeak.com";',
    'if (client.connect(host, 80)) { String url = "/update?api_key=K&field1=5"; client.print(String("GET ") + url + " HTTP/1.1\\r\\nHost: " + host + "\\r\\n\\r\\n"); while (client.available()) { Serial.println(client.readStringUntil(\'\\n\')); } client.stop(); }'), ok('9'), 1000);
  assert.strictEqual(x.sent[0].url, 'https://api.thingspeak.com/update?api_key=K&field1=5'); assert(x.serial.includes('9'));
  console.log('PASS ThingSpeak with WiFiClient');

  let button = '1';
  x = await go(code('7_esp32_blynk.ino'), q => ({ code:200, body:/\/get/.test(q.url) ? button : '' }), 8000);
  assert(x.sent.some(q => q.url === 'https://blynk.cloud/external/api/update?token=YOUR_AUTH_TOKEN&v0=29'), x.sent.map(q => q.url).join());
  assert(x.sent.some(q => q.url.endsWith('&v1=65')));
  assert(x.serial.includes('LED ON from app')); assert.strictEqual(x.r.circuit.view.get('l').level, 1);
  console.log('PASS Blynk send and app control');

  x = await go(wrap('#include <HTTPClient.h>', 'HTTPClient http; http.begin("http://example.com/x"); Serial.println(http.GET());'), ok(''), 500);
  assert.strictEqual(x.sent.length, 0); assert(x.serial.startsWith('-1'));
  x = await go(code('6_esp32_dht11_thingspeak.ino'), ok('1'), 1000, design('uno', ['t.VCC b.5V', 't.DATA b.D4', 't.GND b.GND']));
  assert.strictEqual(x.sent.length, 0); assert(x.log.includes('no Wi-Fi'));
  console.log('PASS other sites and boards without Wi-Fi are refused');
})().catch(e => { console.error(e); process.exit(1); });
