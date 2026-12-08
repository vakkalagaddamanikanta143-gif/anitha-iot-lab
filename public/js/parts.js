/* Boards, components and project ideas. Add a new component by adding one entry to PARTS. */
(function (root) {
'use strict';
const D = n => Array.from({ length:n }, (_, i) => i);
const uno = () => {
  const gpio = {}; D(14).forEach(i => gpio['D'+i] = i); D(6).forEach(i => gpio['A'+i] = 14+i); return gpio;
};
const BOARDS = {
  uno:     { name:'Arduino UNO', color:'#00797f', gpio:uno(), adc:[14,15,16,17,18,19], adcMax:1023, i2c:[18,19], led:13, names:{ A0:14,A1:15,A2:16,A3:17,A4:18,A5:19 },
             L:['5V','3V3','VIN','GND','GND2','A0','A1','A2','A3','A4','A5'], R:['D13','D12','D11','D10','D9','D8','D7','D6','D5','D4','D3','D2','D1','D0'] },
  nano:    { name:'Arduino Nano', color:'#1c4f9c', gpio:{ ...uno(), A6:20, A7:21 }, adc:[14,15,16,17,18,19,20,21], adcMax:1023, i2c:[18,19], led:13, names:{ A0:14,A1:15,A2:16,A3:17,A4:18,A5:19,A6:20,A7:21 },
             L:['5V','3V3','VIN','GND','GND2','A0','A1','A2','A3','A4','A5','A6','A7'], R:['D13','D12','D11','D10','D9','D8','D7','D6','D5','D4','D3','D2','D1','D0'] },
  nodemcu: { name:'NodeMCU ESP8266', color:'#263238', esp:true, gpio:{ D0:16,D1:5,D2:4,D3:0,D4:2,D5:14,D6:12,D7:13,D8:15,RX:3,TX:1,A0:17 }, adc:[17], adcMax:1023, i2c:[4,5], led:2,
             names:{ D0:16,D1:5,D2:4,D3:0,D4:2,D5:14,D6:12,D7:13,D8:15,A0:17 },
             L:['A0','VIN','3V3','GND','GND2','RX','TX'], R:['D0','D1','D2','D3','D4','D5','D6','D7','D8'] },
  esp32:   { name:'ESP32 DevKit', color:'#222831', esp:true, adcMax:4095, adc:[2,4,12,13,14,15,25,26,27,32,33,34,35,36,39], i2c:[21,22], led:2, names:{ A0:36,A3:39,A4:32,A5:33,A6:34,A7:35 },
             gpio:Object.fromEntries([2,4,5,12,13,14,15,16,17,18,19,21,22,23,25,26,27,32,33,34,35,36,39].map(i => ['G'+i, i])),
             L:['VIN','3V3','GND','GND2','G36','G39','G34','G35','G32','G33','G25','G26','G27','G14','G12'], R:['G23','G22','G21','G19','G18','G5','G17','G16','G4','G2','G15','G13'] },
};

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
// I2C/SPI style helpers for the board
const SPI_PINS = { uno:[13,11,12], nano:[13,11,12], nodemcu:[14,13,12], esp32:[18,23,19] };   // SCK, MOSI, MISO

const api = { BOARDS, PARTS, PROJECTS, CATEGORIES, LED_COLORS, WIRE_COLORS, SPI_PINS };
if (typeof module !== 'undefined') module.exports = api; else root.Catalog = api;
})(this);
