/* Drawings of the real hardware. All original SVG; no photos or brand logos.
   make(tag, attributes, ...children) creates one SVG node. */
(function (root) {
'use strict';
function pen(make) {
  const rect = (x, y, w, h, fill, a) => make('rect', { x, y, width:Math.max(0, w), height:Math.max(0, h), fill, ...a });
  const dot = (cx, cy, r, fill, a) => make('circle', { cx, cy, r, fill, ...a });
  const path = (d, stroke, width = 1, fill = 'none', a) => make('path', { d, stroke, 'stroke-width':width, fill, ...a });
  const label = (x, y, str, size = 6, color = '#fff', a) => make('text', { x, y, 'text-anchor':'middle', style:`font-size:${size}px;fill:${color};font-weight:700`, ...a }, str);
  const chip = (x, y, w, h, name) => [ ...Array.from({ length:Math.floor((w - 4) / 6) }, (_, i) => [rect(x + 3 + i * 6, y - 3, 3, 4, '#c9ced6'), rect(x + 3 + i * 6, y + h - 1, 3, 4, '#c9ced6')]).flat(),
    rect(x, y, w, h, '#15171c', { rx:2 }), dot(x + 5, y + 5, 1.5, '#777'), name && label(x + w / 2, y + h / 2 + 2, name, 5, '#b9bec8') ];
  const can = (x, y, r) => [dot(x, y, r, '#cfd4da', { stroke:'#7b828c', 'stroke-width':1.5 }), dot(x, y, r * 0.68, '#2b2f36'), dot(x - r * 0.25, y - r * 0.25, r * 0.18, '#6b7280')];
  const cap = (x, y, r = 5) => [dot(x, y, r, '#d5d9de', { stroke:'#555' }), path(`M${x - r} ${y - r * 0.4}A${r} ${r} 0 0 1 ${x + r * 0.4} ${y - r}Z`, 'none', 0, '#222')];
  const screw = (x, y, w) => [rect(x, y, w, 12, '#1565c0', { rx:1 }), ...Array.from({ length:Math.floor(w / 11) }, (_, i) => [dot(x + 6 + i * 11, y + 6, 3.5, '#d5d9de'), path(`M${x + 4 + i * 11} ${y + 6}h4`, '#555', 1)]).flat()];
  return { rect, dot, path, label, chip, can, cap, screw };
}

/* the controller board; pins sit on the left and right edges */
function board(make, B, w, h) {
  const { rect, dot, path, label, chip, cap } = pen(make);
  const look = B.look, mid = w / 2, out = [];
  const add = (...x) => out.push(...x.flat(3));
  add(rect(2, 30, 11, h - 36, '#101216', { rx:2 }), rect(w - 13, 30, 11, h - 36, '#101216', { rx:2 }));           // header strips
  for (const [x, y] of [[9, 9], [w - 9, 9]]) add(dot(x, y, 4.5, '#d8c27a'), dot(x, y, 2.5, '#fbfaf7'));         // mounting holes
  if (look.usb === 'b') add(rect(mid - 52, -14, 30, 20, '#c3c8cf', { rx:2, stroke:'#6b7280' }), rect(mid - 46, -14, 18, 6, '#8b929c'));
  else if (look.usb) { const width = look.usb === 'c' ? 24 : 22; add(rect(mid - width / 2, h - 9, width, 15, '#c3c8cf', { rx:look.usb === 'c' ? 6 : 2, stroke:'#6b7280' }), rect(mid - width / 2 + 4, h + 1, width - 8, 3, '#40454d', { rx:1 })); }
  if (look.jack) add(rect(mid + 24, -14, 28, 20, '#17181c', { rx:3 }), dot(mid + 38, -7, 5, '#555'));
  let y = 30;
  const room = () => h - 22 - y, size = Math.min(84, w - 80);
  if (look.module) {                                    // radio module with metal shield and PCB antenna
    const mh = Math.min(look.camera ? 48 : 78, Math.max(40, room() - 8));
    add(rect(mid - size / 2, y, size, mh, '#23272e', { rx:2, stroke:'#4b515b' }),
      path(`M${mid - size / 2 + 6} ${y + 12}v-7h8v7h8v-7h8v7h8v-7h8v7h8v-7h8v7`, '#d8c27a', 2),
      rect(mid - size / 2 + 4, y + 16, size - 8, mh - 20, '#c9ced6', { rx:2, stroke:'#8b929c' }),
      label(mid, y + 16 + (mh - 20) / 2 + 3, look.module, 7, '#2b2f36'));
    y += mh + 8;
  }
  if (look.camera) { const r = Math.min(24, Math.max(14, room() / 2 - 2));
    add(rect(mid - r - 5, y, (r + 5) * 2, r * 2 + 8, '#0b0c0f', { rx:4 }), dot(mid, y + r + 4, r, '#2b2f36', { stroke:'#8b929c', 'stroke-width':2 }), dot(mid, y + r + 4, r * 0.5, '#0a1a3a'), dot(mid - r * 0.2, y + r - 1, r * 0.15, '#cfe3ff')); y += r * 2 + 14; }
  if (look.matrix && room() > 50) { add(rect(mid - 42, y, 84, 40, '#111', { rx:2 }));
    for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) add(dot(mid - 36 + c * 8, y + 6 + r * 9.3, 2, '#7a1f1f')); y += 48; }
  if (look.chip === 'dip' && room() > 70) { const ch = Math.min(112, room() - 30);
    for (let i = 0; i < Math.floor(ch / 8); i++) add(rect(mid - 20, y + 4 + i * 8, 6, 3, '#c9ced6'), rect(mid + 14, y + 4 + i * 8, 6, 3, '#c9ced6'));
    add(rect(mid - 15, y, 30, ch, '#15171c', { rx:2 }), path(`M${mid - 5} ${y}a5 5 0 0 0 10 0`, '#777', 1), label(mid, y + ch / 2, 'ATMEGA328P', 5.5, '#b9bec8', { transform:`rotate(90 ${mid} ${y + ch / 2})` })); y += ch + 10; }
  else if (look.chip === 'qfp' && room() > 44) { add(chip(mid - 18, y + 4, 36, 36), label(mid, y + 25, 'MCU', 6, '#b9bec8')); y += 52; }
  if (room() > 18) { add(cap(mid - 28, y + 8), cap(mid - 14, y + 8), rect(mid, y + 3, 24, 10, '#c9ced6', { rx:5 })); y += 20; }
  if (room() > 16) add(rect(mid - 30, y + 2, 14, 14, '#c9ced6', { rx:2 }), dot(mid - 23, y + 9, 4, '#c0392b'),
    rect(mid + 4, y + 6, 7, 4, '#ff9f1a'), label(mid + 7, y + 18, 'ON', 5), rect(mid + 20, y + 6, 7, 4, '#35d06a'), label(mid + 24, y + 18, 'L', 5));
  return out;
}

const PCB = { ultrasonic:'#14539a', dht11:'#1d6fb8', dht22:'#5f6b78', pir:'#17603a', rfid:'#14539a', mpu6050:'#14539a', adxl345:'#8e1f1f', bmp280:'#5b2a86',
  max30102:'#5b2a86', mlx90614:'#5b2a86', gps:'#14539a', pulse:'#8e1f1f', ecg:'#8e1f1f', hx711:'#17603a', relay1:'#14539a', relay2:'#14539a', l298n:'#8e1f1f',
  lcd:'#17603a', lcdi2c:'#17603a', oled:'#14539a', tcs3200:'#17181c', fingerprint:'#2b2f36', led:'#3f4652', rgb:'#3f4652', motor:'#3f4652', pump:'#3f4652', fan:'#3f4652',
  bulb:'#3f4652', powerrail:'#3f4652', servo:'#3f4652', buzzer:'#3f4652', resistor:'#3f4652', button:'#3f4652', pot:'#3f4652', battery:'#3f4652' };
const pcb = type => PCB[type] || '#1f4d7a';

/* the sensor itself, drawn in a 100 x 56 box */
function hardware(make, type) {
  const { rect, dot, path, label, chip, can, cap, screw } = pen(make);
  const out = [], add = (...x) => out.push(...x.flat(3));
  const mesh = () => { add(dot(50, 28, 26, '#b9c0c9', { stroke:'#6b7280', 'stroke-width':3 }), dot(50, 28, 19, '#8b929c'));
    for (let i = -16; i <= 16; i += 5) add(path(`M${50 + i} ${28 - Math.sqrt(361 - i * i)}V${28 + Math.sqrt(361 - i * i)}M${50 - Math.sqrt(361 - i * i)} ${28 + i}H${50 + Math.sqrt(361 - i * i)}`, '#d5d9de', 0.8)); };
  const trimmer = (x, y) => add(rect(x - 7, y - 7, 14, 14, '#1e5fd0', { rx:1 }), dot(x, y, 4, '#d8c27a'), path(`M${x - 3} ${y}h6M${x} ${y - 3}v6`, '#555'));
  const module = () => { trimmer(14, 16); add(chip(30, 14, 24, 16, 'LM393'), rect(8, 40, 7, 4, '#ff5a4a'), rect(20, 40, 7, 4, '#35d06a')); };
  const holes = () => add(dot(6, 6, 3, '#d8c27a'), dot(94, 6, 3, '#d8c27a'));
  switch (type) {
    case 'ultrasonic': add(can(24, 26, 21), can(76, 26, 21), rect(43, 6, 14, 8, '#c9ced6', { rx:4 }), label(50, 52, 'HC-SR04', 7)); break;
    case 'dht11': case 'dht22': add(rect(24, 2, 52, 52, type === 'dht11' ? '#2f8fe0' : '#eef1f4', { rx:3, stroke:'#16456e' }));
      for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) add(rect(29 + c * 11.5, 7 + r * 9, 7, 5, type === 'dht11' ? '#0f4c81' : '#8b929c', { rx:1 })); break;
    case 'pir': add(rect(18, 4, 64, 48, '#e9edf0', { rx:4 }), dot(50, 28, 23, '#f7f9fa', { stroke:'#aab2bd' }));
      for (const r of [8, 16]) add(dot(50, 28, r, 'none', { stroke:'#c3cad2' })); add(path('M50 5V51M27 28H73M34 12L66 44M66 12L34 44', '#d4dae0')); break;
    case 'ir': case 'flame': case 'sound': case 'hall': case 'tilt': case 'vibration': case 'ldr':
      module();
      if (type === 'ir') add(rect(60, 10, 30, 10, '#eef1f4', { rx:5, stroke:'#aab' }), rect(60, 30, 30, 10, '#111', { rx:5 }));
      if (type === 'flame') add(path('M62 28H78', '#c9ced6', 2), rect(76, 20, 20, 16, '#111', { rx:8 }), dot(90, 25, 2, '#556'));
      if (type === 'sound') add(dot(76, 27, 17, '#c9ced6', { stroke:'#6b7280', 'stroke-width':2 }), dot(76, 27, 11, '#222'));
      if (type === 'hall') add(path('M62 28H78', '#c9ced6', 2), path('M78 20h14l3 5v11H75V25Z', 'none', 0, '#15171c'));
      if (type === 'tilt') add(rect(62, 19, 30, 18, '#d5d9de', { rx:9, stroke:'#6b7280' }));
      if (type === 'vibration') add(rect(62, 18, 30, 20, '#1e5fd0', { rx:3 }), path('M66 23h22M66 28h22M66 33h22', '#cfe3ff'));
      if (type === 'ldr') add(dot(76, 27, 15, '#e8b07a', { stroke:'#8a5a2a' }), path('M66 20h18v5H68v5h16v5H66', '#a8321f', 1.8));
      break;
    case 'mq2': case 'mq3': case 'mq4': case 'mq7': case 'mq135': mesh(); add(label(12, 50, type.toUpperCase().replace('MQ', 'MQ-'), 7)); trimmer(86, 44); break;
    case 'dust': add(rect(18, 2, 64, 52, '#2b2f36', { rx:4 }), dot(50, 28, 14, '#08090b', { stroke:'#6b7280', 'stroke-width':2 }), label(50, 51, 'GP2Y1010', 5)); break;
    case 'soil': add(rect(4, 14, 26, 26, '#14539a', { rx:2 }), path('M30 22C42 22 40 14 52 14M30 32C42 32 40 40 52 40', '#d5d9de', 1.5),
      path('M52 8h20v34l-5 12l-5-12V22h-0v20l-5 12l-5-12Z', 'none', 0, '#d8b24a')); trimmer(17, 27); break;
    case 'rain': add(rect(40, 2, 54, 52, '#b8863a', { rx:3 })); for (let i = 0; i < 10; i++) add(path(i % 2 ? `M${44 + i * 5} 8V52` : `M${44 + i * 5} 4V48`, '#e9edf0', 2.2));
      add(rect(4, 16, 24, 24, '#14539a', { rx:2 }), path('M28 24H40M28 32H40', '#d5d9de', 1.5)); trimmer(16, 28); break;
    case 'water': add(rect(26, 0, 48, 56, '#a8231f', { rx:2 })); for (let i = 0; i < 7; i++) add(rect(31 + i * 6, 12, 2.5, 42, '#d8c27a')); add(chip(40, 3, 20, 6)); break;
    case 'flow': add(rect(2, 20, 96, 18, '#e9edf0', { rx:2, stroke:'#8b929c' }), rect(26, 6, 48, 46, '#f7f9fa', { rx:8, stroke:'#8b929c' }), dot(50, 29, 15, '#d5d9de', { stroke:'#8b929c' }), path('M42 29h14l-5-5m5 5l-5 5', '#374151', 2.5)); break;
    case 'ph': case 'tds': case 'turbidity': add(rect(4, 12, 40, 32, '#14539a', { rx:2 }), chip(12, 20, 24, 14) , path('M44 28C60 28 56 8 70 8', '#222', 3));
      add(rect(68, 4, 16, 38, type === 'ph' ? '#2b2f36' : '#e9edf0', { rx:5, stroke:'#6b7280' }), type === 'ph' ? dot(76, 47, 8, '#cfe9ff', { stroke:'#6b9' }) : [rect(70, 40, 3, 12, '#c9ced6'), rect(79, 40, 3, 12, '#c9ced6')]); break;
    case 'gps': add(rect(2, 10, 40, 38, '#14539a', { rx:2 }), rect(8, 18, 28, 24, '#c9ced6', { rx:2 }), label(22, 33, 'NEO-6M', 6, '#222'), path('M42 28H56', '#222', 2), rect(56, 6, 40, 44, '#d9c9a0', { rx:3 }), rect(66, 18, 20, 20, '#c9ced6')); break;
    case 'lm35': add(path('M34 10h32v18a16 14 0 0 1-32 0Z', 'none', 0, '#15171c'), path('M40 40V56M50 42V56M60 40V56', '#c9ced6', 2.5), label(50, 24, 'LM35', 8)); break;
    case 'ds18b20': add(path('M2 14C30 14 20 44 48 36', '#15171c', 5), rect(46, 29, 12, 14, '#222'), rect(56, 30, 40, 12, '#d5d9de', { rx:6, stroke:'#7b828c' })); break;
    case 'mpu6050': case 'adxl345': case 'bmp280': holes(); add(chip(36, 16, 28, 24), cap(20, 30), cap(80, 30), label(50, 52, { mpu6050:'GY-521 MPU6050', adxl345:'ADXL345', bmp280:'BMP280' }[type], 7)); break;
    case 'mlx90614': holes(); add(dot(50, 26, 18, '#d5d9de', { stroke:'#7b828c', 'stroke-width':2 }), dot(50, 26, 8, '#1b2430'), label(50, 54, 'MLX90614', 7)); break;
    case 'max30102': holes(); add(rect(34, 14, 32, 22, '#15171c', { rx:3 }), dot(44, 25, 4, '#ff3b30'), dot(57, 25, 5, '#2b3a55'), label(50, 52, 'MAX30102', 7)); break;
    case 'pulse': add(dot(50, 28, 26, '#b3231f', { stroke:'#e9edf0' }), path('M50 40C32 28 40 16 50 25C60 16 68 28 50 40Z', 'none', 0, '#fff'), dot(50, 29, 4, '#2e7d32')); break;
    case 'ecg': holes(); add(chip(14, 16, 28, 22, 'AD8232'), rect(70, 8, 20, 20, '#15171c', { rx:3 }), dot(80, 18, 5, '#555'), path('M50 44l6 0l4-12l5 20l5-8h20', '#fff', 1.5)); break;
    case 'tcs3200': for (const [x, y] of [[18, 12], [82, 12], [18, 44], [82, 44]]) add(dot(x, y, 7, '#f7f9ff', { stroke:'#9aa' })); add(rect(36, 14, 28, 28, '#111', { rx:2, stroke:'#555' }));
      ['#e11', '#1b3', '#22e', '#ddd'].forEach((c, i) => add(rect(42 + (i % 2) * 9, 20 + (i > 1) * 9, 7, 7, c))); break;
    case 'touch': add(rect(24, 6, 52, 44, '#c0392b', { rx:5 }), dot(50, 28, 17, 'none', { stroke:'#fff', 'stroke-width':2 }), dot(50, 28, 6, '#fff')); break;
    case 'hx711': add(rect(2, 4, 96, 18, '#c9ced6', { rx:2, stroke:'#7b828c' }), dot(30, 13, 5, '#7b828c'), dot(46, 13, 5, '#7b828c'), dot(12, 13, 2.5, '#444'), dot(88, 13, 2.5, '#444'), rect(24, 30, 52, 22, '#17603a', { rx:2 }), chip(36, 35, 28, 12, 'HX711')); break;
    case 'flex': add(rect(6, 22, 20, 12, '#222'), path('M26 28H94', '#b8863a', 9), path('M30 28H92', '#222', 3, 'none', { 'stroke-dasharray':'6 4' })); break;
    case 'fsr': add(rect(4, 24, 40, 8, '#d9c27a'), dot(68, 28, 24, '#222', { stroke:'#d9c27a', 'stroke-width':3 }), dot(68, 28, 14, 'none', { stroke:'#666' })); break;
    case 'fingerprint': add(rect(20, 2, 60, 52, '#15171c', { rx:8 }), rect(32, 10, 36, 36, '#1e6fd0', { rx:5 })); for (const r of [4, 8, 12]) add(make('ellipse', { cx:50, cy:28, rx:r, ry:r * 1.25, fill:'none', stroke:'#cfe3ff' })); break;
    case 'rfid': add(rect(2, 2, 96, 52, '#1559a8', { rx:3 })); for (const d of [0, 4, 8]) add(rect(50 + d, 7 + d, 42 - d * 2, 42 - d * 2, 'none', { stroke:'#d8c27a', rx:3 })); add(chip(14, 18, 22, 18, 'RC522')); break;
    case 'acs712': add(screw(6, 4, 44), chip(54, 22, 26, 20, 'ACS712'), cap(18, 38), label(52, 53, 'CURRENT', 7)); break;
    case 'zmpt': add(rect(40, 4, 42, 40, '#1e5fd0', { rx:3 }), dot(61, 24, 11, '#16408c'), screw(4, 8, 22), label(50, 54, 'ZMPT101B', 7)); trimmer(16, 38); break;
    case 'voltage': add(screw(30, 4, 44), rect(34, 28, 14, 8, '#15171c'), rect(56, 28, 14, 8, '#15171c'), label(50, 50, '0-25 V', 8)); break;
    case 'pot': add(dot(50, 28, 25, '#14539a', { stroke:'#0d3566', 'stroke-width':2 }), dot(50, 28, 15, '#e9edf0'), path('M50 28L50 15', '#c0392b', 3), label(86, 50, '10K', 7)); break;
    case 'button': add(rect(26, 6, 48, 46, '#c9ced6', { rx:4 }), dot(50, 29, 15, '#c0392b', { stroke:'#7f1d1d', 'stroke-width':2 })); for (const [x, y] of [[31, 11], [69, 11], [31, 47], [69, 47]]) add(dot(x, y, 2.5, '#555')); break;
    case 'resistor': add(path('M2 28H98', '#c9ced6', 2.5), rect(24, 18, 52, 20, '#d9b98c', { rx:9 })); ['#8b4513', '#111', '#d50000', '#d4af37'].forEach((c, i) => add(rect(33 + i * 10 + (i === 3) * 3, 18, 4.5, 20, c))); break;
    case 'l298n': add(rect(30, 0, 40, 26, '#15171c')); for (let i = 0; i < 6; i++) add(path(`M${34 + i * 6.5} 0V26`, '#555', 1.5)); add(chip(36, 30, 28, 14, 'L298N'), cap(18, 14, 8), cap(82, 14, 8), screw(34, 46, 33)); break;
  }
  return out;
}

/* Wire route between two pins. Each end is [x, y, side]; side is -1 (left edge), 1 (right edge),
   'up' (top edge) or 0 (a hole inside a part). lane keeps neighbouring wires apart. */
function wire(a, b, style, lane = 0) {
  const [x1, y1, s1] = a, [x2, y2, s2] = b;
  if (style === 'curved') return `M${x1} ${y1}Q${(x1 + x2) / 2} ${Math.max(y1, y2) + 25} ${x2} ${y2}`;
  if (style === 'straight') return `M${x1} ${y1}L${x2} ${y2}`;
  const stub = 14 + (lane % 5) * 5;
  const end = (x, y, s) => s === 'up' ? [x, y - stub] : [x + s * stub, y];      // leave the pin cleanly
  const p = end(x1, y1, s1), q = end(x2, y2, s2), points = [[x1, y1], p];
  const shift = ((lane % 7) - 3) * 5;
  const fits = x => !(s1 === 1 && x < p[0]) && !(s1 === -1 && x > p[0]) && !(s2 === 1 && x < q[0]) && !(s2 === -1 && x > q[0]);
  let x = null;
  if (s1 === 1 && s2 === 1) x = Math.max(p[0], q[0]);
  else if (s1 === -1 && s2 === -1) x = Math.min(p[0], q[0]);
  else x = [(p[0] + q[0]) / 2 + shift, (p[0] + q[0]) / 2, p[0], q[0]].find(fits) ?? null;
  if (x !== null) points.push([x, p[1]], [x, q[1]]);
  else { const y = (p[1] + q[1]) / 2 + shift; points.push([p[0], y], [q[0], y]); }   // pins face away from each other
  points.push(q, [x2, y2]);
  let clean = points.filter((c, i) => !i || c[0] !== points[i - 1][0] || c[1] !== points[i - 1][1]);
  // drop points in the middle of a straight run
  clean = clean.filter((c, i) => { const a = clean[i - 1], b = clean[i + 1]; return !a || !b || !((a[0] === c[0] && c[0] === b[0]) || (a[1] === c[1] && c[1] === b[1])); });
  if (style === '45') {                 // cut every square corner at 45 degrees
    const cut = [clean[0]];
    for (let i = 1; i < clean.length - 1; i++) {
      const a = clean[i - 1], c = clean[i], b = clean[i + 1];
      const before = Math.hypot(c[0] - a[0], c[1] - a[1]), after = Math.hypot(b[0] - c[0], b[1] - c[1]);
      const k = Math.min(18, before / 2, after / 2);
      cut.push([c[0] + (a[0] - c[0]) * k / before, c[1] + (a[1] - c[1]) * k / before], [c[0] + (b[0] - c[0]) * k / after, c[1] + (b[1] - c[1]) * k / after]);
    }
    clean = [...cut, clean.at(-1)];
  }
  return clean.map(([x, y], i) => `${i ? 'L' : 'M'}${Math.round(x * 10) / 10} ${Math.round(y * 10) / 10}`).join('');
}

const api = { board, hardware, pcb, pen, wire };
if (typeof module !== 'undefined') module.exports = api; else root.Art = api;
})(this);
