const assert = require('assert'), fs = require('fs'), path = require('path');
const { createRunner } = require('../public/js/sim.js');
const Sketch = require('../public/js/interpreter.js');
const code = f => fs.readFileSync(path.join(__dirname, '..', 'examples', f), 'utf8');
const design = (types, wires) => ({ parts: Object.entries(types).map(([id, type]) => ({ id, type, x: 0, y: 0 })), wires: wires.map(w => w.split(' ')) });
const advance = (r, from, to) => { for (let t = from; t <= to; t += 16) r.step(t); assert.strictEqual(r.error, null); r.circuit.refresh(); };
const test = (name, fn) => { fn(); console.log('PASS', name); };

test('blink drives the LED', () => {
  const r = createRunner(code('1_uno_blink.ino'), design({ b: 'uno', l: 'led' }, ['b.D13 l.A', 'l.K b.GND']));
  advance(r, 0, 500); assert.strictEqual(r.circuit.view.get('l').level, 1);
  advance(r, 516, 1500); assert.strictEqual(r.circuit.view.get('l').level, 0);
  advance(r, 1516, 3500); assert(r.passed);
});
test('irrigation: relay, external pump and I2C LCD', () => {
  const r = createRunner(code('2_uno_smart_irrigation.ino'), design({ b: 'uno', s: 'soil', r: 'relay1', p: 'pump', e: 'battery', d: 'lcdi2c' },
    ['b.5V s.VCC', 'b.GND s.GND', 's.AO b.A0', 'b.5V r.VCC', 'b.GND r.GND', 'r.IN b.D7', 'e.+ r.COM', 'r.NO p.+', 'p.- e.-', 'b.5V d.VCC', 'b.GND d.GND', 'd.SDA b.A4', 'd.SCL b.A5']));
  advance(r, 0, 1000); assert.strictEqual(r.circuit.view.get('p').level, 1); assert(r.circuit.view.get('d').rows[1].startsWith('Pump ON'));
  r.circuit.setInput('s', 'wet', 90); advance(r, 1016, 2000); assert.strictEqual(r.circuit.view.get('p').level, 0);
});
test('ESP32 ultrasonic and buzzer', () => {
  const r = createRunner(code('3_esp32_parking.ino'), design({ b: 'esp32', u: 'ultrasonic', z: 'buzzer' },
    ['b.VIN u.VCC', 'b.GND u.GND', 'u.TRIG b.G5', 'u.ECHO b.G18', 'z.+ b.G19', 'z.- b.GND']));
  advance(r, 0, 800); assert(/Distance: (99\.9|100\.0)/.test(r.circuit.serial()), r.circuit.serial()); assert.strictEqual(r.circuit.view.get('z').level, 0);
  r.circuit.setInput('u', 'cm', 10); advance(r, 816, 1600); assert.strictEqual(r.circuit.view.get('z').level, 1);
});
test('NodeMCU DHT11 and OLED', () => {
  const r = createRunner(code('4_nodemcu_weather.ino'), design({ b: 'nodemcu', t: 'dht11', o: 'oled' },
    ['b.3V3 t.VCC', 'b.GND t.GND', 't.DATA b.D4', 'b.3V3 o.VCC', 'b.GND o.GND', 'o.SCL b.D1', 'o.SDA b.D2']));
  advance(r, 0, 1200); assert(r.circuit.serial().includes('29.00,65.00')); assert(r.circuit.view.get('o').rows[1].startsWith('Temp: 29.0'));
});
test('breadboard and motor driver', () => {
  const r = createRunner('void setup(){pinMode(8,OUTPUT);pinMode(9,OUTPUT);digitalWrite(8,HIGH);digitalWrite(9,LOW);} void loop(){}',
    design({ b: 'uno', d: 'l298n', m: 'motor', e: 'battery', x: 'breadboard' }, ['e.+ d.12V', 'e.- d.GND', 'b.D8 x.t1a', 'x.t1b d.IN1', 'b.D9 d.IN2', 'd.OUT1 m.A', 'd.OUT2 m.B']));
  advance(r, 0, 200); assert.strictEqual(r.circuit.view.get('m').level, 1);
});
test('language features', () => {
  const r = createRunner(`int a[3]={1,2,3}; int sum(){int s=0; for(int i=0;i<3;i++) s+=a[i]; return s;}
    void setup(){ int x=7/2; float y=7/2.0; switch(x){case 3: Serial.print("three "); break; default: Serial.print("no");}
    Serial.print(sum()); Serial.print(" "); Serial.print(y); byte k=255; k++; Serial.print(" "); Serial.println(k); } void loop(){delay(100);}`,
    design({ b: 'uno', l: 'led' }, ['b.D13 l.A']));
  advance(r, 0, 100); assert.strictEqual(r.circuit.serial(), 'three 6 3.50 0\n');
});
test('infinite loop does not freeze; errors are reported', () => {
  const d = design({ b: 'uno', l: 'led' }, ['b.D13 l.A']);
  const r = createRunner('void setup(){while(1){}} void loop(){}', d); advance(r, 0, 100); assert(!r.passed);
  assert.throws(() => createRunner('void setup(){ int x = 1 } void loop(){}', d), /Line 1/);
  const bad = createRunner('void setup(){ constructor(); } void loop(){}', d); bad.step(0); assert(/not supported/.test(bad.error));
  assert.throws(() => createRunner(code('1_uno_blink.ino'), design({ b: 'uno' }, ['b.5V b.GND'])), /Short circuit/);
  assert.throws(() => Sketch.parse('void setup(){}'), /setup\(\) and loop\(\)/);
});
