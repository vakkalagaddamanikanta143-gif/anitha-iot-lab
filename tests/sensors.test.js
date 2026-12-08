// Every library-based sensor: wire it, run a sketch, change the reading while it runs.
const assert = require('assert');
const { createRunner } = require('../public/js/sim.js');
const { PARTS, BOARDS, CATEGORIES, SPI_PINS } = require('../public/js/parts.js');

function run(board, part, wires, code) {
  const supply = board === 'uno' ? '5V' : '3V3';
  const all = [`b.${supply} s.VCC`, 'b.GND s.GND', ...wires];
  const r = createRunner(code, { parts: [{ id: 'b', type: board }, { id: 's', type: part }], wires: all.map(w => w.split(' ')) });
  let t = 0;
  return {
    r, set: (k, v) => r.circuit.setInput('s', k, v),
    go(ms = 1500) { for (const end = t + ms; t < end; t += 10) r.step(t); assert.strictEqual(r.error, null, part + ': ' + r.error); },
    last: () => r.circuit.serial().trim().split('\n').pop(),
    serial: () => r.circuit.serial(),
  };
}
const sketch = (head, setup, body) => `${head}\nvoid setup(){ Serial.begin(9600); ${setup} }\nvoid loop(){ ${body} delay(200); }`;
const test = (name, fn) => { fn(); console.log('PASS', name); };
const i2c = ['s.SDA b.A4', 's.SCL b.A5'];
const change = (x, before, key, value, after) => { x.go(); assert(before.test(x.last()), `before: ${x.last()}`); x.set(key, value); x.go(); assert(after.test(x.last()), `after: ${x.last()}`); };

test('every part has a listed category', () => {
  for (const [id, p] of Object.entries(PARTS)) assert(p.grid || CATEGORIES.includes(p.cat), id);
});
test('DHT22 and DS18B20', () => {
  change(run('uno', 'dht22', ['s.DATA b.D2'], sketch('#include <DHT.h>\nDHT dht(2, DHT22);', 'dht.begin();', 'Serial.println(dht.readTemperature());')), /29\.00/, 't', -10, /-10\.00/);
  change(run('uno', 'ds18b20', ['s.DATA b.D2'], sketch('OneWire ow(2); DallasTemperature sensors(&ow);', 'sensors.begin();', 'sensors.requestTemperatures(); Serial.println(sensors.getTempCByIndex(0), 1);')), /28\.0/, 't', 80.5, /80\.5/);
});
test('BMP280, MLX90614, MPU6050, ADXL345', () => {
  change(run('uno', 'bmp280', i2c, sketch('Adafruit_BMP280 bmp;', 'bmp.begin(0x76);', 'Serial.println(bmp.readPressure()/100);')), /1008/, 'hpa', 950, /950/);
  change(run('uno', 'mlx90614', i2c, sketch('Adafruit_MLX90614 mlx = Adafruit_MLX90614();', 'mlx.begin();', 'Serial.println(mlx.readObjectTempC());')), /36\.50/, 'obj', 39, /39\.00/);
  change(run('uno', 'mpu6050', i2c, sketch('#include <MPU6050.h>\nMPU6050 mpu;', 'mpu.initialize();', 'Serial.println(mpu.getAccelerationX());')), /^0$/, 'ax', 90, /16384/);
  change(run('uno', 'adxl345', i2c, sketch('Adafruit_ADXL345_Unified accel = Adafruit_ADXL345_Unified(12345);', 'accel.begin();', 'Serial.println(accel.getY());')), /^0$/, 'ay', 90, /256/);
});
test('MAX30102 heart rate and SpO2', () => {
  const x = run('uno', 'max30102', i2c, sketch('MAX30105 sensor;', 'sensor.begin(Wire, I2C_SPEED_FAST); sensor.setup();', 'Serial.println(sensor.getIR() > 50000 ? "finger" : "none");'));
  change(x, /none/, 'on', 1, /finger/);
  const y = run('uno', 'max30102', i2c, sketch('PulseOximeter pox;', 'pox.begin();', 'pox.update(); Serial.println(pox.getSpO2());'));
  y.set('on', 1); change(y, /98/, 'spo2', 91, /91/);
  const z = run('uno', 'max30102', i2c, 'MAX30105 s; int beats=0; void setup(){Serial.begin(9600); s.begin();} void loop(){ if(checkForBeat(s.getIR())){beats++; Serial.println(beats);} delay(20);}');
  z.set('on', 1); z.set('bpm', 60); z.go(5000); assert(+z.last() >= 4 && +z.last() <= 6, z.last());
});
test('GPS over SoftwareSerial and Serial2', () => {
  const body = 'while (ss.available() > 0) gps.encode(ss.read()); if (gps.location.isValid()) Serial.println(gps.location.lat(), 4);';
  change(run('uno', 'gps', ['s.TX b.D4'], sketch('TinyGPSPlus gps; SoftwareSerial ss(4, 3);', 'ss.begin(9600);', body)), /16\.5062/, 'lat', 17.385, /17\.3850/);
  const e = run('esp32', 'gps', ['s.TX b.G16'], sketch('TinyGPSPlus gps;', 'Serial2.begin(9600, SERIAL_8N1, 16, 17);', body.replace(/ss\./g, 'Serial2.')));
  e.go(); assert(/16\.5062/.test(e.last()));
});
test('load cell HX711', () => {
  change(run('uno', 'hx711', ['s.DT b.D3', 's.SCK b.D2'], sketch('HX711 scale;', 'scale.begin(3, 2); scale.set_scale(420.f); scale.tare();', 'Serial.println(scale.get_units(5), 0);')), /^0$/, 'g', 750, /^750$/);
});
test('fingerprint reader', () => {
  const x = run('uno', 'fingerprint', ['s.TX b.D2'], sketch('SoftwareSerial port(2, 3); Adafruit_Fingerprint finger = Adafruit_Fingerprint(&port);', 'finger.begin(57600);',
    'if (finger.getImage() == FINGERPRINT_OK && finger.image2Tz() == FINGERPRINT_OK) { if (finger.fingerSearch() == FINGERPRINT_OK) Serial.println(finger.fingerID); else Serial.println("denied"); } else Serial.println("waiting");'));
  change(x, /waiting/, 'on', 1, /denied/); x.set('id', 7); change(x, /denied/, 'known', 1, /^7$/);
});
test('RC522 RFID card', () => {
  const [sck, mosi, miso] = SPI_PINS.uno;
  const x = run('uno', 'rfid', [`s.SCK b.D${sck}`, `s.MOSI b.D${mosi}`, `s.MISO b.D${miso}`, 's.SDA b.D10', 's.RST b.D9'], sketch('MFRC522 rfid(10, 9);', 'SPI.begin(); rfid.PCD_Init();',
    'if (rfid.PICC_IsNewCardPresent() && rfid.PICC_ReadCardSerial()) { for (byte i = 0; i < rfid.uid.size; i++) Serial.print(rfid.uid.uidByte[i], HEX); Serial.println(); rfid.PICC_HaltA(); }'));
  x.go(); assert.strictEqual(x.serial(), ''); x.set('on', 1); x.go(); assert.strictEqual(x.serial(), 'DEADBEEF\n');
});
test('colour sensor TCS3200', () => {
  const x = run('uno', 'tcs3200', ['s.S2 b.D4', 's.S3 b.D5', 's.OUT b.D6'], sketch('', 'pinMode(4,OUTPUT); pinMode(5,OUTPUT); pinMode(6,INPUT);', 'digitalWrite(4,LOW); digitalWrite(5,LOW); Serial.println(pulseIn(6, LOW));'));
  x.go(); const before = +x.last(); x.set('r', 20); x.go(); assert(+x.last() > before);
});
test('flow sensor with an interrupt', () => {
  const x = run('uno', 'flow', ['s.OUT b.D2'], 'volatile int pulses = 0; void count(){ pulses++; } void setup(){ Serial.begin(9600); attachInterrupt(digitalPinToInterrupt(2), count, RISING); } void loop(){ pulses = 0; delay(1000); Serial.println(pulses / 7.5, 1); }');
  x.set('lpm', 10); x.go(3200); assert(Math.abs(+x.last() - 10) < 0.5, x.last()); x.set('lpm', 20); x.go(3200); assert(Math.abs(+x.last() - 20) < 0.5, x.last());
});
test('analog sensors follow their sliders', () => {
  const read = (part, pin) => run('uno', part, [`s.${pin} b.A0`], sketch('', '', 'Serial.println(analogRead(A0));'));
  for (const [part, pin, key, value] of [['ph','PO','ph',2], ['tds','AO','ppm',900], ['turbidity','AO','ntu',2500], ['flex','OUT','bend',90], ['fsr','OUT','force',90], ['acs712','OUT','amp',4], ['dust','VO','ug',400]]) {
    const x = read(part, pin); x.go(); const a = x.last(); x.set(key, value); x.go(); assert.notStrictEqual(x.last(), a, part);
  }
  for (const [part, pin] of [['pulse','S'], ['ecg','OUTPUT'], ['zmpt','OUT']]) {
    const x = run('uno', part, [`s.${pin} b.A0`], sketch('', '', 'int lo=1023, hi=0; for(int i=0;i<800;i++){ int v=analogRead(A0); lo=min(lo,v); hi=max(hi,v); delay(2);} Serial.println(hi-lo);'));
    x.go(6000); assert(+x.last() > 100, part + ' ' + x.last());
  }
});
test('large sketch and String formatting', () => {
  const x = run('uno', 'tilt', ['s.DO b.D2'], '// ' + 'x'.repeat(900000) + '\n' + sketch('', '', 'Serial.println(String(3.14159, 3));'));
  x.go(500); assert.strictEqual(x.last(), '3.142');
});
