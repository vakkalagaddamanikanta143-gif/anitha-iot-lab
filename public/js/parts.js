/* Boards, components and project ideas. Add a new component by adding one entry to PARTS. */
(function (root) {
'use strict';
const D = n => Array.from({ length:n }, (_, i) => i);
const seq = (prefix, from, to) => D(Math.abs(to - from) + 1).map(i => prefix + (from + (to > from ? i : -i)));
/* gpio: pin name -> number used in code. analog: A0..An start at this number. */
function arduino(name, o) {
  const gpio = {}, names = {};
  D(o.digital).forEach(i => gpio['D' + i] = i);
  D(o.analogs).forEach(i => { gpio['A' + i] = o.a0 + i; names['A' + i] = o.a0 + i; });
  Object.assign(gpio, o.extra);
  return { name, family:'arduino', gpio, names, adc:D(o.analogs).map(i => o.a0 + i), adcMax:1023, a0:o.a0, analogs:o.analogs, led:13, ...o };
}
/* ESP32 style boards: pin names are G<number> */
function espBoard(name, o) {
  const gpio = Object.fromEntries(o.pins.map(i => ['G' + i, i]));
  const L = o.L, R = o.R || o.pins.filter(i => !L.includes('G' + i)).map(i => 'G' + i).reverse();
  return { name, family:'esp', esp:true, wifi:true, wide:true, v3:true, gpio, adcMax:4095, names:{}, led:2, ...o, L, R };
}
const POWER_PINS = ['5V','3V3','VIN','GND','GND2'];
const R_UNO = seq('D', 13, 0);
const uno = (name, look, extra) => arduino(name, { digital:14, analogs:6, a0:14, i2c:[18,19], spi:[13,11,12], look, L:[...POWER_PINS, ...seq('A', 0, 5)], R:R_UNO, ...extra });
const nanoLike = (name, look, extra) => arduino(name, { digital:14, analogs:8, a0:14, i2c:[18,19], spi:[13,11,12], look, L:[...POWER_PINS, ...seq('A', 0, 7)], R:R_UNO, ...extra });
const micro = (name, look, extra) => arduino(name, { digital:17, analogs:6, a0:18, i2c:[2,3], spi:[15,16,14], look, L:[...POWER_PINS, ...seq('A', 0, 5)], R:seq('D', 16, 0), ...extra });
const mega = (name, look, extra) => arduino(name, { digital:54, analogs:16, a0:54, i2c:[20,21], spi:[52,51,50], look,
  L:[...POWER_PINS, ...seq('A', 0, 15), ...seq('D', 22, 37)], R:[...seq('D', 21, 0), ...seq('D', 38, 53)], ...extra });

const esp8266 = (name, look, L) => ({ name, family:'esp', esp:true, wifi:true, wide:true, v3:true, pwm1023:true, look,
  gpio:{ D0:16,D1:5,D2:4,D3:0,D4:2,D5:14,D6:12,D7:13,D8:15,RX:3,TX:1,A0:17 }, adc:[17], adcMax:1023, i2c:[4,5], spi:[14,13,12], led:2,
  names:{ D0:16,D1:5,D2:4,D3:0,D4:2,D5:14,D6:12,D7:13,D8:15,A0:17 }, L, R:['D0','D1','D2','D3','D4','D5','D6','D7','D8'] });

const dev = [2,4,5,12,13,14,15,16,17,18,19,21,22,23,25,26,27,32,33,34,35,36,39];
const G = list => list.map(i => 'G' + i);
const classic = { adc:[0,2,4,12,13,14,15,25,26,27,32,33,34,35,36,39], i2c:[21,22], spi:[18,23,19], rx2:16, inputOnly:[34,35,36,39], names:{ A0:36,A3:39,A4:32,A5:33,A6:34,A7:35 } };

const BOARDS = {
  uno:uno('Arduino UNO', { pcb:'#00797f', chip:'dip', usb:'b', jack:true }),
  unor4min:uno('Arduino UNO R4 Minima', { pcb:'#00797f', chip:'qfp', usb:'c', jack:true }, { wide:true }),
  unor4wifi:uno('Arduino UNO R4 WiFi', { pcb:'#00797f', chip:'qfp', usb:'c', jack:true, matrix:true, module:'ESP32-S3' }, { wide:true, wifi:true }),
  nano:nanoLike('Arduino Nano', { pcb:'#14539a', chip:'qfp', usb:'mini' }),
  nanoevery:nanoLike('Arduino Nano Every', { pcb:'#00696f', chip:'qfp', usb:'micro' }),
  nano33iot:nanoLike('Arduino Nano 33 IoT', { pcb:'#00696f', chip:'qfp', usb:'micro', module:'NINA' }, { wide:true, wifi:true, v3:true }),
  nanoesp32:arduino('Arduino Nano ESP32', { digital:14, analogs:8, a0:17, i2c:[21,22], spi:[13,11,12], wide:true, wifi:true, v3:true, esp:true, adcMax:4095,
    look:{ pcb:'#00696f', usb:'c', module:'ESP32-S3' }, L:['VIN','3V3','GND','GND2', ...seq('A', 0, 7)], R:R_UNO }),
  mega:mega('Arduino Mega 2560', { pcb:'#00797f', chip:'qfp', usb:'b', jack:true }),
  due:mega('Arduino Due', { pcb:'#10586f', chip:'qfp', usb:'micro', jack:true }, { wide:true, v3:true }),
  leonardo:micro('Arduino Leonardo', { pcb:'#00797f', chip:'qfp', usb:'micro', jack:true }),
  micro:micro('Arduino Micro', { pcb:'#14539a', chip:'qfp', usb:'micro' }),
  promini:nanoLike('Arduino Pro Mini', { pcb:'#14539a', chip:'qfp' }),
  mkr1010:arduino('Arduino MKR WiFi 1010', { digital:15, analogs:7, a0:15, i2c:[11,12], spi:[9,8,10], led:6, wide:true, wifi:true, v3:true,
    look:{ pcb:'#00696f', chip:'qfp', usb:'micro', module:'NINA' }, L:['5V','VIN','3V3','GND','GND2', ...seq('A', 0, 6)], R:seq('D', 14, 0) }),

  esp32:espBoard('ESP32 DevKit V1 (30 pin)', { ...classic, pins:dev, look:{ pcb:'#1d2127', usb:'micro', module:'ESP-WROOM-32' },
    L:['VIN','3V3','GND','GND2', ...G([36,39,34,35,32,33,25,26,27,14,12])], R:G([23,22,21,19,18,5,17,16,4,2,15,13]) }),
  esp32c38:espBoard('ESP32 DevKitC (38 pin)', { ...classic, pins:[0,1,3, ...dev], look:{ pcb:'#1d2127', usb:'micro', module:'ESP32-WROOM' },
    L:['5V','3V3','GND','GND2', ...G([36,39,34,35,32,33,25,26,27,14,12,13])], R:G([23,22,1,3,21,19,18,5,17,16,4,0,2,15]) }),
  esp32cam:espBoard('ESP32-CAM', { ...classic, pins:[0,1,3,2,4,12,13,14,15,16], i2c:[14,15], spi:[14,15,12], led:4, inputOnly:[], names:{},
    look:{ pcb:'#1d2127', module:'ESP32-S', camera:true }, L:['5V','3V3','GND','GND2', ...G([12,13,15,14,2,4])], R:G([1,3,0,16]) }),
  esp32s2:espBoard('ESP32-S2 Saola', { pins:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21], adc:D(20).map(i => i + 1), adcMax:8191, i2c:[8,9], spi:[12,11,13], led:18,
    look:{ pcb:'#1d2127', usb:'micro', module:'ESP32-S2' }, L:['5V','3V3','GND','GND2', ...G([1,2,3,4,5,6,7,8,9,10])] }),
  esp32s3:espBoard('ESP32-S3 DevKitC', { pins:[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,35,36,37,38,39,40,41,42,47,48], adc:D(20).map(i => i + 1), i2c:[8,9], spi:[12,11,13], led:48,
    look:{ pcb:'#1d2127', usb:'c', module:'ESP32-S3' }, L:['5V','3V3','GND','GND2', ...G([4,5,6,7,15,16,17,18,8,3,9,10,11,12,13,14])] }),
  esp32c3:espBoard('ESP32-C3 DevKitM', { pins:[0,1,2,3,4,5,6,7,8,9,10,18,19,20,21], adc:[0,1,2,3,4,5], i2c:[8,9], spi:[4,6,5], led:8,
    look:{ pcb:'#1d2127', usb:'micro', module:'ESP32-C3' }, L:['5V','3V3','GND','GND2', ...G([2,3,0,1,10])] }),
  esp32c6:espBoard('ESP32-C6 DevKitC', { pins:[0,1,2,3,4,5,6,7,8,9,10,11,12,13,15,18,19,20,21,22,23], adc:[0,1,2,3,4,5,6], i2c:[6,7], spi:[21,19,20], led:8,
    look:{ pcb:'#1d2127', usb:'c', module:'ESP32-C6' }, L:['5V','3V3','GND','GND2', ...G([4,5,6,7,0,1,8,10,11,2,3])] }),
  nodemcu:esp8266('NodeMCU ESP8266', { pcb:'#1d2127', usb:'micro', module:'ESP-12E' }, ['A0','VIN','3V3','GND','GND2','RX','TX']),
  d1mini:esp8266('Wemos D1 Mini', { pcb:'#14539a', usb:'micro', module:'ESP-12F' }, ['5V','3V3','GND','GND2','A0','RX','TX']),
};
for (const b of Object.values(BOARDS)) b.color = b.look.pcb;
const SPI_PINS = Object.fromEntries(Object.entries(BOARDS).map(([k, b]) => [k, b.spi]));   // SCK, MOSI, MISO

const slider = (key, label, min, max, value, unit = '', step = 1) => ({ key, label, min, max, value, unit, step });
const toggle = (key, label) => ({ key, label, toggle:true, value:0 });
/* analog module with AO + DO; level() returns the AO voltage as 0..1 */
const MOTION = 'Motion and distance', WEATHER = 'Temperature and weather', GAS = 'Gas and air quality', WATER = 'Water and farming',
  HEALTH = 'Health', LIGHT = 'Light, sound and fire', TOUCH = 'Touch, force and security', POWER = 'Electrical';
/* analog module with AO + DO; level() returns the AO voltage as 0..1 */
const analogModule = (cat, name, input, level, doActive) => ({ name, cat, L:['VCC','GND','DO','AO'], power:['VCC','GND'], inputs:[input],
  out:s => ({ AO:{ an:level(s) }, DO:{ dig:doActive(s) ? 0 : 1 } }) });
const digitalModule = (cat, name, label, activeLow, pins = ['VCC','OUT','GND'], sig = 'OUT') => ({ name, cat, L:pins, power:['VCC','GND'], inputs:[toggle('on', label)],
  out:s => ({ [sig]:{ dig: (s.on ? 1 : 0) ^ (activeLow ? 1 : 0) } }) });
/* single analog output; volts() gives the output voltage */
const voltModule = (cat, name, inputs, volts, pin = 'AO') => ({ name, cat, L:['VCC','GND',pin], power:['VCC','GND'], inputs,
  out:(s, vref) => ({ [pin]:{ an:volts(s) / vref } }) });
/* modules read through a library (I2C, serial or one data wire) */
const bus = (cat, name, L, inputs) => ({ name, cat, L, power:['VCC','GND'], inputs });
const i2c = (cat, name, inputs) => bus(cat, name, ['VCC','GND','SCL','SDA'], inputs);
const gas = name => analogModule(GAS, name, slider('gas','Gas level',0,100,10,'%'), s => 0.05 + s.gas * 0.0095, s => s.gas > 50);
const climate = [slider('t','Temperature',0,50,29,'°C'), slider('h','Humidity',20,90,65,'%')];
const axes = [slider('ax','Tilt X',-90,90,0,'°'), slider('ay','Tilt Y',-90,90,0,'°')];
/* heart waveform: 0..1 pulse shape at the chosen beats per minute */
const beat = (bpm, ms) => { const x = (ms % (60000 / bpm)) / (60000 / bpm); return Math.exp(-(((x - 0.15) / 0.045) ** 2)) + 0.25 * Math.exp(-(((x - 0.45) / 0.08) ** 2)); };

const hole = []; D(10).forEach(c => { hole.push(`t${c+1}a`, `t${c+1}b`, `b${c+1}a`, `b${c+1}b`); });
const rails = D(6).flatMap(i => [`P${i+1}`, `N${i+1}`]);

const PARTS = {
  breadboard:{ name:'Breadboard', cat:'Basics', grid:true, pins:[...rails, ...hole],
    links:[D(6).map(i => `P${i+1}`), D(6).map(i => `N${i+1}`), ...D(10).flatMap(c => [[`t${c+1}a`,`t${c+1}b`], [`b${c+1}a`,`b${c+1}b`]])] },
  resistor:{ name:'Resistor', cat:'Basics', L:['1'], R:['2'], links:[['1','2']] },
  button:{ name:'Push Button', cat:'Basics', L:['1'], R:['2'], inputs:[toggle('on','Pressed')], switch:s => s.on ? [['1','2']] : [] },
  pot:{ name:'10k Potentiometer', cat:'Basics', L:['VCC','OUT','GND'], power:['VCC','GND'], inputs:[slider('pos','Knob',0,100,50,'%')], out:s => ({ OUT:{ an:s.pos/100, dig:s.pos > 50 ? 1 : 0 } }) },
  battery:{ name:'External Supply', cat:'Basics', R:['+','-'], visual:'supply' },
  powerrail:{ name:'VCC / GND Extension', cat:'Basics', L:['VCCIN','GNDIN'], R:D(8).flatMap(i => ['VCC' + (i + 1), 'GND' + (i + 1)]),
    links:[['VCCIN', ...D(8).map(i => 'VCC' + (i + 1))], ['GNDIN', ...D(8).map(i => 'GND' + (i + 1))]] },

  ultrasonic:{ name:'HC-SR04 Ultrasonic', cat:MOTION, L:['VCC','TRIG','ECHO','GND'], power:['VCC','GND'], inputs:[slider('cm','Distance',2,400,100,'cm')] },
  ir:digitalModule(MOTION,'IR Obstacle Sensor','Object detected', true),
  pir:digitalModule(MOTION,'PIR HC-SR501','Motion detected', false),
  mpu6050:i2c(MOTION,'MPU6050 Accel + Gyro', [...axes, slider('gz','Turn rate Z',-250,250,0,'°/s')]),
  adxl345:i2c(MOTION,'ADXL345 Accelerometer', axes),
  vibration:digitalModule(MOTION,'SW-420 Vibration','Vibrating', false, ['VCC','DO','GND'], 'DO'),
  tilt:digitalModule(MOTION,'Tilt Sensor','Tilted', false, ['VCC','DO','GND'], 'DO'),
  hall:digitalModule(MOTION,'Hall Effect Sensor','Magnet near', true),
  gps:bus(MOTION,'NEO-6M GPS', ['VCC','GND','TX','RX'], [slider('lat','Latitude',8,37,16.5062,'°',0.0001), slider('lng','Longitude',68,97,80.648,'°',0.0001), slider('kmph','Speed',0,120,0,'km/h')]),

  dht11:bus(WEATHER,'DHT11 Temp & Humidity', ['VCC','DATA','GND'], climate),
  dht22:bus(WEATHER,'DHT22 Temp & Humidity', ['VCC','DATA','GND'], [slider('t','Temperature',-40,80,29,'°C'), slider('h','Humidity',0,100,65,'%')]),
  lm35:{ name:'LM35 Temperature', cat:WEATHER, L:['VCC','OUT','GND'], power:['VCC','GND'], inputs:[slider('t','Temperature',0,100,30,'°C')], out:(s, vref) => ({ OUT:{ an:s.t * 0.01 / vref } }) },
  ds18b20:bus(WEATHER,'DS18B20 Waterproof Temp', ['VCC','DATA','GND'], [slider('t','Temperature',-55,125,28,'°C',0.5)]),
  bmp280:i2c(WEATHER,'BMP280 Pressure + Temp', [slider('t','Temperature',-20,60,29,'°C'), slider('hpa','Pressure',900,1100,1008,'hPa')]),
  rain:analogModule(WEATHER,'Rain Sensor', slider('wet','Rain amount',0,100,0,'%'), s => 1 - s.wet * 0.0095, s => s.wet > 30),

  mq2:gas('MQ-2 Smoke / LPG'), mq3:gas('MQ-3 Alcohol'), mq4:gas('MQ-4 Methane'), mq7:gas('MQ-7 Carbon Monoxide'), mq135:gas('MQ-135 Air Quality'),
  dust:{ name:'GP2Y1010 Dust Sensor', cat:GAS, L:['VCC','GND','LED','VO'], power:['VCC','GND'], inputs:[slider('ug','Dust',0,500,40,'µg/m³')], out:(s, vref) => ({ VO:{ an:(0.6 + s.ug * 0.005) / vref } }) },

  soil:analogModule(WATER,'Soil Moisture', slider('wet','Soil moisture',0,100,30,'%'), s => 1 - s.wet * 0.0095, s => s.wet > 50),
  water:{ name:'Water Level Sensor', cat:WATER, L:['VCC','GND','S'], power:['VCC','GND'], inputs:[slider('lvl','Water level',0,100,20,'%')], out:s => ({ S:{ an:s.lvl * 0.007, dig:s.lvl > 50 ? 1 : 0 } }) },
  flow:{ name:'YF-S201 Water Flow', cat:WATER, L:['VCC','OUT','GND'], power:['VCC','GND'], inputs:[slider('lpm','Flow',0,30,5,'L/min')],
    out:s => ({ OUT:{ hz:s.lpm * 7.5, dig:ms => s.lpm && (ms * s.lpm * 7.5 / 1000) % 1 < 0.5 ? 1 : 0 } }) },
  ph:voltModule(WATER,'pH Sensor', [slider('ph','pH value',0,14,7,'pH',0.1)], s => 2.5 + (7 - s.ph) * 0.18, 'PO'),
  tds:voltModule(WATER,'TDS Sensor', [slider('ppm','TDS',0,1000,250,'ppm')], s => s.ppm / 434),
  turbidity:voltModule(WATER,'Turbidity Sensor', [slider('ntu','Turbidity',0,3000,100,'NTU')], s => 4.2 - s.ntu * 0.0009),

  max30102:i2c(HEALTH,'MAX30102 Heart + SpO2', [toggle('on','Finger placed'), slider('bpm','Heart rate',40,180,75,'bpm'), slider('spo2','SpO2',70,100,98,'%')]),
  pulse:{ name:'Pulse Sensor', cat:HEALTH, L:['VCC','GND','S'], power:['VCC','GND'], inputs:[slider('bpm','Heart rate',40,180,75,'bpm')], out:s => ({ S:{ an:ms => 0.5 + 0.35 * beat(s.bpm, ms) } }) },
  ecg:{ name:'AD8232 ECG', cat:HEALTH, L:['VCC','GND','OUTPUT','LO+','LO-'], power:['VCC','GND'], inputs:[slider('bpm','Heart rate',40,180,75,'bpm'), toggle('off','Leads off')],
    out:s => ({ OUTPUT:{ an:s.off ? 0 : ms => 0.45 + 0.45 * beat(s.bpm, ms) }, 'LO+':{ dig:s.off }, 'LO-':{ dig:s.off } }) },
  mlx90614:i2c(HEALTH,'MLX90614 IR Thermometer', [slider('obj','Object temperature',20,110,36.5,'°C',0.1), slider('amb','Room temperature',0,50,28,'°C')]),

  ldr:analogModule(LIGHT,'LDR Light Sensor', slider('lux','Light',0,100,60,'%'), s => 1 - s.lux * 0.0095, s => s.lux > 50),
  tcs3200:{ name:'TCS3200 Colour Sensor', cat:LIGHT, L:['VCC','GND','S0','S1','S2','S3','OUT'], power:['VCC','GND'], inputs:[slider('r','Red',0,255,200), slider('g','Green',0,255,60), slider('b','Blue',0,255,40)] },
  sound:digitalModule(LIGHT,'Sound Sensor','Sound heard', true),
  flame:analogModule(LIGHT,'Flame Sensor', slider('fire','Flame strength',0,100,0,'%'), s => 1 - s.fire * 0.0095, s => s.fire > 40),

  touch:digitalModule(TOUCH,'TTP223 Touch','Touched', false, ['VCC','SIG','GND'], 'SIG'),
  hx711:bus(TOUCH,'Load Cell + HX711', ['VCC','DT','SCK','GND'], [slider('g','Weight',0,5000,0,'g')]),
  flex:voltModule(TOUCH,'Flex Sensor (module)', [slider('bend','Bend',0,90,0,'°')], s => 1.2 + s.bend * 0.025, 'OUT'),
  fsr:voltModule(TOUCH,'Force Sensor FSR (module)', [slider('force','Force',0,100,0,'%')], s => s.force * 0.045, 'OUT'),
  fingerprint:bus(TOUCH,'R307 Fingerprint', ['VCC','GND','TX','RX'], [toggle('on','Finger placed'), toggle('known','Finger is enrolled'), slider('id','Enrolled ID',1,127,1)]),
  rfid:bus(TOUCH,'RC522 RFID Reader', ['VCC','RST','GND','MISO','MOSI','SCK','SDA'], [toggle('on','Card on reader'), slider('card','Card number',1,3,1)]),

  acs712:voltModule(POWER,'ACS712 Current (5A)', [slider('amp','Current',-5,5,0,'A',0.1)], s => 2.5 + s.amp * 0.185, 'OUT'),
  zmpt:{ name:'ZMPT101B AC Voltage', cat:POWER, L:['VCC','GND','OUT'], power:['VCC','GND'], inputs:[slider('vac','AC voltage (RMS)',0,250,230,'V')],
    out:(s, vref) => ({ OUT:{ an:ms => (2.5 + Math.sin(ms * 0.1 * Math.PI) * s.vac * 0.008) / vref } }) },
  voltage:{ name:'DC Voltage Sensor 0-25V', cat:POWER, L:['S','-'], T:['IN+','IN-'], power:[null,'-'], inputs:[slider('volts','Measured voltage',0,25,12,'V',0.1)], out:(s, vref) => ({ S:{ an:s.volts / 5 / vref } }) },

  led:{ name:'LED', cat:'Outputs', L:['A','K'], visual:'led' },
  rgb:{ name:'RGB LED', cat:'Outputs', L:['R','G','B','GND'], visual:'rgb' },
  buzzer:{ name:'Buzzer', cat:'Outputs', L:['+','-'], visual:'buzzer' },
  servo:{ name:'Servo Motor', cat:'Outputs', L:['SIG','VCC','GND'], power:['VCC','GND'], visual:'servo' },
  relay1:{ name:'Relay 1-Channel', cat:'Outputs', L:['VCC','GND','IN'], R:['COM','NO','NC'], power:['VCC','GND'], visual:'relay', relays:[['IN','COM','NO','NC']] },
  relay2:{ name:'Relay 2-Channel', cat:'Outputs', L:['VCC','GND','IN1','IN2'], R:['COM1','NO1','NC1','COM2','NO2','NC2'], power:['VCC','GND'], visual:'relay', relays:[['IN1','COM1','NO1','NC1'],['IN2','COM2','NO2','NC2']] },
  l298n:{ name:'Motor Driver L298N', cat:'Outputs', L:['12V','GND','5V','ENA','IN1','IN2','IN3','IN4','ENB'], R:['OUT1','OUT2','OUT3','OUT4'], power:['12V','GND'] },
  motor:{ name:'DC Gear Motor', cat:'Outputs', L:['A','B'], visual:'motor' },
  pump:{ name:'Water Pump', cat:'Outputs', L:['+','-'], visual:'pump' },
  fan:{ name:'DC Fan', cat:'Outputs', L:['+','-'], visual:'fan' },
  bulb:{ name:'Bulb (relay load)', cat:'Outputs', L:['L','N'], visual:'bulb' },

  lcd:{ name:'LCD 16x2', cat:'Displays', L:['VSS','VDD','V0','RS','RW','E'], R:['D4','D5','D6','D7','A','K'], power:['VDD','VSS'], visual:'lcd' },
  lcdi2c:{ name:'LCD 16x2 I2C', cat:'Displays', L:['GND','VCC','SDA','SCL'], power:['VCC','GND'], visual:'lcd' },
  oled:{ name:'OLED 128x64 I2C', cat:'Displays', L:['GND','VCC','SCL','SDA'], power:['VCC','GND'], visual:'oled' },
};

const P = (id, title, level, parts) => ({ id, title, level, parts });
const PROJECTS = [
  P('custom','My Own Idea (free design)','Open',[]),
  P('blink','LED Blink & Traffic Light','Easy',['led']),
  P('streetlight','Automatic Street Light','Easy',['ldr','led']),
  P('obstacle','IR Object Counter','Easy',['ir','lcdi2c']),
  P('touchlamp','Touch Controlled Lamp','Easy',['touch','relay1','bulb','battery']),
  P('parking','Smart Parking Distance Alert','Medium',['ultrasonic','buzzer','led']),
  P('fire','Fire Alarm System','Medium',['flame','buzzer','led']),
  P('gasleak','Gas Leakage Detector','Medium',['mq2','buzzer','lcdi2c']),
  P('air','Air Quality Monitor','Medium',['mq135','dht11','oled']),
  P('alcohol','Alcohol Detection Engine Lock','Medium',['mq3','relay1','motor','battery','buzzer']),
  P('weather','Weather Station','Medium',['dht11','rain','lcdi2c']),
  P('irrigation','Smart Irrigation System','Medium',['soil','relay1','pump','battery']),
  P('tank','Water Level Controller','Medium',['water','relay1','pump','battery','lcdi2c']),
  P('rainshed','Rain Sensing Wiper / Roof','Medium',['rain','servo']),
  P('dustbin','Smart Dustbin','Medium',['ultrasonic','servo']),
  P('security','Home Security Alarm','Medium',['pir','buzzer','led']),
  P('battmon','Battery Voltage Monitor','Medium',['voltage','lcd','pot']),
  P('fan','Temperature Controlled Fan','Medium',['dht11','relay1','fan','battery']),
  P('robot','Obstacle Avoiding Robot','Hard',['ultrasonic','l298n','motor','battery']),
  P('linefollow','Line Follower Robot','Hard',['ir','l298n','motor','battery']),
  P('fanpump','Fan and Water Pump (2 Relay + External Supply)','Medium',['relay2','fan','pump','battery','dht11','soil']),
  P('homeauto','Home Automation (2 Relay)','Hard',['relay2','bulb','fan','battery','touch']),
  P('industry','Industrial Safety Monitor','Hard',['flame','mq7','dht11','buzzer','relay1','lcdi2c']),
  P('farm','Smart Farming System','Hard',['soil','dht11','rain','ldr','relay1','pump','battery','lcdi2c']),
];

const CATEGORIES = ['Basics', MOTION, WEATHER, GAS, WATER, HEALTH, LIGHT, TOUCH, POWER, 'Outputs', 'Displays'];
const LED_COLORS = { red:'#ff3b30', green:'#2ee65a', blue:'#2f7bff', yellow:'#ffd60a', orange:'#ff9500', white:'#f4f7ff', pink:'#ff5fa2', purple:'#b35cff' };
const WIRE_COLORS = { red:'#d50000', black:'#111111', yellow:'#d9a400', green:'#1f8a4c', blue:'#1565c0', orange:'#e0661b', white:'#b8bcc6', purple:'#7b3fa0', brown:'#7a4a28', grey:'#6b7280', pink:'#d6457f' };
const api = { BOARDS, PARTS, PROJECTS, CATEGORIES, LED_COLORS, WIRE_COLORS, SPI_PINS };
if (typeof module !== 'undefined') module.exports = api; else root.Catalog = api;
})(this);
