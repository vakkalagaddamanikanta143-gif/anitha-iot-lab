// Every board can blink, read an analog sensor and has sound pin definitions.
const assert = require('assert');
const { BOARDS, SPI_PINS } = require('../public/js/parts.js');
const { createRunner } = require('../public/js/sim.js');
for (const [type, B] of Object.entries(BOARDS)) {
  const pins = [...B.L, ...B.R];
  assert.strictEqual(new Set(pins).size, pins.length, type + ' has a repeated pin');
  for (const p of pins) assert(/^(5V|3V3|VIN|GND2?)$/.test(p) || p in B.gpio, `${type}: ${p} has no number`);
  const name = g => pins.find(p => B.gpio[p] === g);
  for (const g of [...B.i2c, ...SPI_PINS[type]]) assert(Object.values(B.gpio).includes(g), `${type}: bus pin ${g}`);
  assert(B.i2c.every(name), type + ' I2C pins must be wireable');
  const out = pins.find(p => p in B.gpio && !(B.inputOnly || []).includes(B.gpio[p]) && !B.adc.includes(B.gpio[p]));
  const adc = pins.find(p => B.adc.includes(B.gpio[p]));
  const design = { parts:[{ id:'b', type }, { id:'l', type:'led' }, { id:'p', type:'pot' }],
    wires:[[`b.${out}`, 'l.A'], ['l.K', 'b.GND'], ['p.VCC', 'b.3V3'], ['p.GND', 'b.GND'], ['p.OUT', `b.${adc}`]] };
  const r = createRunner(`void setup(){ Serial.begin(9600); pinMode(${B.gpio[out]}, OUTPUT); } void loop(){ digitalWrite(${B.gpio[out]}, HIGH); Serial.println(analogRead(${B.gpio[adc]})); delay(100); }`, design);
  for (let t = 0; t < 300; t += 16) r.step(t);
  assert.strictEqual(r.error, null, type + ': ' + r.error);
  assert.strictEqual(r.circuit.refresh().get('l').level, 1, type + ' LED');
  const v = parseInt(r.circuit.serial(), 10);
  assert(Math.abs(v - B.adcMax / 2) <= 2, `${type} analog ${v}`);
}
console.log('PASS', Object.keys(BOARDS).length, 'boards blink and read analog');
