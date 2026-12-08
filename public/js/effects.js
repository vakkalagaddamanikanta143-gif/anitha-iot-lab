/* Live "scene" drawn inside each sensor, showing what the sensor is currently sensing.
   Everything is drawn from the sensor values (s) and the time in seconds (t). */
(function (root) {
'use strict';
const H = 62;   // scene height

function scene(make, type, s, W, t) {
  const el = (tag, a, ...kids) => make(tag, a, ...kids);
  const rect = (x, y, w, h, fill, a) => el('rect', { x, y, width:Math.max(0, w), height:Math.max(0, h), fill, ...a });
  const circle = (cx, cy, r, fill, a) => el('circle', { cx, cy, r:Math.max(0, r), fill, ...a });
  const path = (d, stroke, width = 2, fill = 'none', a) => el('path', { d, stroke, 'stroke-width':width, fill, ...a });
  const text = (x, y, str, color = '#17203a', anchor = 'middle', size = 10) => el('text', { x, y, 'text-anchor':anchor, style:`fill:${color};font-size:${size}px;font-weight:700` }, str);
  const out = [rect(0, 0, W, H, '#eef3f8', { rx:3 })];
  const add = (...x) => out.push(...x);
  const mid = W / 2, frac = n => n - Math.floor(n), wave = (speed, i = 0) => Math.sin(t * speed + i);
  const rnd = i => frac(Math.sin(i * 91.7) * 4375.5);
  const tag = (str, color) => add(text(W - 4, 11, str, color, 'end'));
  const detect = (on, yes, no) => { add(circle(9, 9, 4.5, on ? '#e11d48' : '#9aa5b5', on ? { style:'filter:drop-shadow(0 0 5px #e11d48)' } : {})); tag(on ? yes : no, on ? '#b5163a' : '#5d6070'); };
  const thermo = (x, value, lo, hi) => { const level = Math.min(1, Math.max(0, (value - lo) / (hi - lo))), color = value > 38 ? '#e11d48' : value < 15 ? '#2563eb' : '#ea7a17';
    add(rect(x - 4, 8, 8, 38, '#fff', { stroke:'#475569', rx:4 }), rect(x - 2.5, 44 - 34 * level, 5, 34 * level + 4, color), circle(x, 50, 8, color, { stroke:'#475569' })); };
  const heart = (bpm, active) => { const phase = frac(t * bpm / 60), k = active && phase < 0.18 ? 1.3 : 1;
    add(el('g', { transform:`translate(20 31) scale(${k})` }, path('M0 9C-16 -3 -8 -15 0 -6C8 -15 16 -3 0 9Z', 'none', 0, active ? '#e11d48' : '#9aa5b5')));
    let d = 'M38 34';
    for (let x = 38; x <= W - 6; x += 2) { const q = frac((x / 55) - t * bpm / 60); d += ` L${x} ${34 - (active ? (q < 0.06 ? 20 : q < 0.1 ? -8 : q > 0.3 && q < 0.4 ? 5 : 0) : 0)}`; }
    add(path(d, active ? '#0f766e' : '#9aa5b5', 1.6)); };
  const particles = (n, color, size, speed) => { for (let i = 0; i < n; i++) { const p = frac(t * speed + rnd(i));
    add(circle(8 + rnd(i + 40) * (W - 16) + wave(2, i) * 4, H - p * H, size * (0.6 + p), color, { opacity:(1 - p) * 0.75 })); } };

  switch (type) {
    case 'ultrasonic': {
      const x = 24 + (s.cm - 2) / 398 * (W - 40);
      add(rect(4, 20, 10, 28, '#334155'), circle(9, 27, 4, '#cbd5e1'), circle(9, 41, 4, '#cbd5e1'), rect(x, 16, 9, 36, '#b45309', { rx:2 }));
      for (let i = 0; i < 3; i++) { const p = 18 + frac(t * 1.4 + i / 3) * Math.max(4, x - 18); add(path(`M${p} 22Q${p + 7} 34 ${p} 46`, '#0284c7', 2)); }
      tag(s.cm + ' cm'); break;
    }
    case 'ir': { const x = s.on ? 54 : W - 22; add(rect(6, 24, 22, 20, '#1e293b'), circle(28, 30, 3, '#7c3aed'), circle(28, 39, 3, '#111'), rect(x, 20, 14, 30, '#b45309', { rx:2 }));
      add(path(`M31 31L${x} ${31}`, '#e11d48', 1.5, 'none', { 'stroke-dasharray':'4 3', 'stroke-dashoffset':-t * 20 })); detect(s.on, 'OBJECT', 'clear'); break; }
    case 'pir': { const x = s.on ? mid + wave(1.8) * (mid - 18) : W - 8, step = s.on ? wave(9) * 5 : 0;
      for (const r of [14, 26, 38]) add(path(`M${6} ${34 - r / 2}Q${6 + r} 34 6 ${34 + r / 2}`, s.on ? '#e11d48' : '#9aa5b5', 1.5));
      if (s.on) add(circle(x, 22, 6, '#334155'), path(`M${x} 28V42M${x} 42L${x - 5 - step} 55M${x} 42L${x + 5 + step} 55M${x - 7} 36L${x + 7} 32`, '#334155', 3));
      detect(s.on, 'MOTION', 'no motion'); break; }
    case 'touch': { const y = s.on ? 28 : 10 + wave(2) * 2; add(rect(mid - 20, 46, 40, 8, '#334155', { rx:3 }), rect(mid - 7, y - 12, 14, 30, '#e8b48c', { rx:7 }), rect(mid - 4, y + 8, 8, 8, '#f6d3bd', { rx:3 }));
      if (s.on) for (let i = 0; i < 2; i++) { const p = frac(t * 1.5 + i / 2); add(el('ellipse', { cx:mid, cy:49, rx:22 + p * 28, ry:6 + p * 7, fill:'none', stroke:'#0284c7', opacity:1 - p })); }
      detect(s.on, 'TOUCH', 'no touch'); break; }
    case 'vibration': { const dx = s.on ? wave(45) * 5 : 0; add(rect(mid - 18 + dx, 22, 36, 26, '#1d4e89', { rx:4 }));
      if (s.on) add(path(`M${mid - 30} 24l-7 8l7 8M${mid + 30} 24l7 8l-7 8`, '#e11d48', 2.5)); detect(s.on, 'SHAKING', 'still'); break; }
    case 'tilt': add(path(`M10 54H${W - 10}`, '#64748b', 2), el('g', { transform:`rotate(${s.on ? 35 : 0} ${mid} 38)` }, rect(mid - 24, 30, 48, 16, '#1d4e89', { rx:3 }), circle(mid + (s.on ? 14 : -10), 38, 5, '#facc15')));
      detect(s.on, 'TILTED', 'level'); break;
    case 'hall': { const x = s.on ? 48 : W - 36; add(rect(10, 24, 18, 24, '#111827', { rx:2 }), rect(x, 28, 14, 16, '#dc2626'), rect(x + 14, 28, 14, 16, '#2563eb'), text(x + 7, 40, 'N', '#fff'), text(x + 21, 40, 'S', '#fff'));
      if (s.on) for (const r of [8, 15]) add(el('ellipse', { cx:38, cy:36, rx:r + 3, ry:r, fill:'none', stroke:'#7c3aed', 'stroke-dasharray':'3 3', 'stroke-dashoffset':t * 15 }));
      detect(s.on, 'MAGNET', 'no magnet'); break; }
    case 'sound': { for (let i = 0; i < 14; i++) { const h = s.on ? 6 + Math.abs(wave(11, i * 1.7)) * 36 : 3; add(rect(10 + i * (W - 20) / 14, 38 - h / 2, 5, h, s.on ? '#7c3aed' : '#9aa5b5')); } detect(s.on, 'SOUND', 'quiet'); break; }
    case 'flame': { const k = s.fire / 100;
      add(rect(mid - 16, 52, 32, 7, '#7c4a21', { rx:2 }));
      if (k > 0) { const f = 1 + wave(17) * 0.12, h = (14 + 36 * k) * f, w = 8 + 14 * k, sway = wave(9) * 3;
        add(path(`M${mid} 52C${mid - w} 48 ${mid - w / 2} ${52 - h * 0.6} ${mid + sway} ${52 - h}C${mid + w / 2} ${52 - h * 0.6} ${mid + w} 48 ${mid} 52Z`, 'none', 0, '#f97316', { style:'filter:drop-shadow(0 0 8px #fb923c)' }),
          path(`M${mid} 52C${mid - w / 2} 49 ${mid - w / 4} ${52 - h * 0.4} ${mid - sway / 2} ${52 - h * 0.55}C${mid + w / 4} ${52 - h * 0.4} ${mid + w / 2} 49 ${mid} 52Z`, 'none', 0, '#fde047')); }
      tag(s.fire + '%', s.fire > 40 ? '#b5163a' : '#17203a'); break; }
    case 'mq2': case 'mq3': case 'mq4': case 'mq7': case 'mq135':
      particles(Math.round(s.gas / 3), s.gas > 50 ? '#6b7280' : '#94a3b8', 4, 0.35); if (s.gas > 50) add(rect(1, 1, W - 2, H - 2, 'none', { stroke:'#e11d48', 'stroke-width':2, opacity:0.5 + wave(8) * 0.5 })); tag(s.gas + '%', s.gas > 50 ? '#b5163a' : '#17203a'); break;
    case 'dust': particles(Math.round(s.ug / 10), '#a16207', 1.8, 0.2); tag(s.ug + ' µg/m³'); break;
    case 'rain': { add(path('M28 20a10 10 0 0 1 9-14a14 14 0 0 1 25 2a10 10 0 0 1 4 18H32a8 8 0 0 1-4-6Z', 'none', 0, s.wet > 30 ? '#64748b' : '#cbd5e1'));
      for (let i = 0; i < Math.round(s.wet / 4); i++) { const x = 14 + rnd(i) * (W - 40), y = 24 + frac(t * 1.8 + rnd(i + 9)) * 32; add(path(`M${x} ${y}l-2 7`, '#2563eb', 1.8)); }
      add(rect(4, 56, W - 8, 4, '#2563eb', { opacity:s.wet / 100 })); tag(s.wet + '%'); break; }
    case 'soil': { const k = s.wet / 100, droop = (1 - k) * 12, soil = `rgb(${Math.round(190 - 110 * k)},${Math.round(150 - 100 * k)},${Math.round(100 - 70 * k)})`;
      add(rect(4, 38, W - 8, 22, soil, { rx:3 }), path(`M${mid} 40V20`, '#15803d', 3), path(`M${mid} 28q-12 -12 -22 ${droop - 4}q14 6 22 ${4 - droop}`, 'none', 0, k < 0.3 ? '#a3a33a' : '#22c55e'),
        path(`M${mid} 24q12 -12 22 ${droop - 4}q-14 6 -22 ${4 - droop}`, 'none', 0, k < 0.3 ? '#a3a33a' : '#16a34a')); tag(s.wet + '%'); break; }
    case 'water': { const h = s.lvl / 100 * 46, y = 56 - h; add(path(`M30 8V57H${W - 30}V8`, '#475569', 3));
      if (h > 0) add(path(`M32 ${y}q${(W - 64) / 4} ${wave(4) * 4} ${(W - 64) / 2} 0t${(W - 64) / 2} 0V55H32Z`, 'none', 0, '#38bdf8')); tag(s.lvl + '%'); break; }
    case 'flow': { add(rect(4, 28, W - 8, 18, '#bfdbfe', { stroke:'#475569' }));
      if (s.lpm) for (let i = 0; i < 6; i++) add(circle(8 + frac(t * s.lpm / 18 + i / 6) * (W - 16), 37, 3.5, '#1d4ed8'));
      add(el('g', { transform:`rotate(${(t * s.lpm * 40) % 360} ${mid} 37)` }, path(`M${mid - 11} 37H${mid + 11}M${mid} 26V48`, '#0f172a', 3))); tag(s.lpm + ' L/min'); break; }
    case 'ph': case 'tds': case 'turbidity': {
      const color = type === 'ph' ? `hsl(${Math.round(s.ph / 14 * 270)},75%,55%)` : type === 'tds' ? '#7dd3fc' : `rgb(${Math.round(150 - s.ntu / 3000 * 40)},${Math.round(215 - s.ntu / 3000 * 110)},${Math.round(245 - s.ntu / 3000 * 190)})`;
      add(rect(mid - 28, 20, 56, 36, color, { opacity:0.85 }), path(`M${mid - 29} 8V57H${mid + 29}V8`, '#475569', 2.5), rect(mid - 3, 4, 6, 36, '#1e293b', { rx:2 }));
      if (type !== 'ph') { const n = Math.round(type === 'tds' ? s.ppm / 40 : s.ntu / 110); for (let i = 0; i < n; i++) add(circle(mid - 24 + rnd(i) * 48, 24 + rnd(i + 5) * 28 + wave(2, i) * 2, 1.6, '#713f12')); }
      tag(type === 'ph' ? 'pH ' + s.ph : type === 'tds' ? s.ppm + ' ppm' : s.ntu + ' NTU'); break; }
    case 'ldr': { const k = s.lux / 100; add(rect(0, 0, W, H, `rgb(${Math.round(20 + 200 * k)},${Math.round(30 + 205 * k)},${Math.round(70 + 180 * k)})`, { rx:3 }));
      if (k > 0.35) { add(circle(mid, 32, 8 + 7 * k, '#facc15', { style:'filter:drop-shadow(0 0 8px #facc15)' }));
        for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + t * 0.6, r = 18 + 6 * k; add(path(`M${mid + Math.cos(a) * r} ${32 + Math.sin(a) * r}l${Math.cos(a) * 7 * k} ${Math.sin(a) * 7 * k}`, '#facc15', 2)); } }
      else add(path(`M${mid + 6} 18a15 15 0 1 0 8 24a12 12 0 0 1-8-24Z`, 'none', 0, '#e2e8f0'), circle(22, 16, 1.5, '#fff'), circle(W - 24, 40, 1.5, '#fff'));
      tag(s.lux + '%', k < 0.5 ? '#fff' : '#17203a'); break; }
    case 'dht11': case 'dht22': thermo(24, s.t, 0, 50); { const x = mid + 22, y = 40 + wave(3) * 2; add(path(`M${x} ${y - 26}q18 22 0 28q-18 -6 0 -28Z`, 'none', 0, '#38bdf8', { opacity:0.25 + s.h / 133 })); add(text(x, 58, s.h + '% RH')); } tag(s.t + ' °C'); break;
    case 'lm35': case 'ds18b20': thermo(mid, s.t, type === 'lm35' ? 0 : -55, type === 'lm35' ? 100 : 125); tag(s.t + ' °C'); break;
    case 'bmp280': thermo(22, s.t, -20, 60); add(circle(mid + 20, 36, 21, '#fff', { stroke:'#475569', 'stroke-width':2 }));
      { const a = Math.PI * (0.8 + (s.hpa - 900) / 200 * 1.4); add(path(`M${mid + 20} 36l${Math.cos(a) * 17} ${Math.sin(a) * 17}`, '#e11d48', 2.5), text(mid + 20, 52, s.hpa)); } tag(s.t + ' °C'); break;
    case 'mlx90614': thermo(W - 26, s.obj, 20, 110); add(rect(8, 26, 24, 20, '#334155', { rx:3 }));
      for (let i = 0; i < 3; i++) { const x = 38 + frac(t + i / 3) * (W - 80); add(path(`M${x} 28q-6 8 0 16`, s.obj > 38 ? '#e11d48' : '#f59e0b', 2)); } add(text(mid, 12, s.obj + ' °C')); break;
    case 'max30102': heart(s.bpm, !!s.on); add(text(W - 4, 11, s.on ? `${s.bpm} bpm  ${s.spo2}%` : 'place finger', '#17203a', 'end')); break;
    case 'pulse': heart(s.bpm, true); tag(s.bpm + ' bpm'); break;
    case 'ecg': heart(s.bpm, !s.off); tag(s.off ? 'LEADS OFF' : s.bpm + ' bpm', s.off ? '#b5163a' : '#17203a'); break;
    case 'mpu6050': case 'adxl345': { const roll = s.ax, squash = 1 - Math.abs(s.ay) / 140, spin = s.gz ? wave(Math.abs(s.gz) / 30) * s.gz / 20 : 0;
      add(path(`M8 56H${W - 8}`, '#94a3b8', 1), el('g', { transform:`translate(${mid} 34) rotate(${roll + spin}) scale(1 ${squash})` }, rect(-30, -11, 60, 22, '#1d4ed8', { rx:3 }), rect(-8, -6, 16, 12, '#111827'), path(`M0 0V${-20 - s.ay / 6}`, '#e11d48', 2)));
      tag(`X ${s.ax}° Y ${s.ay}°`); break; }
    case 'gps': { for (let x = 12; x < W; x += 22) add(path(`M${x} 0V${H}`, '#cbd5e1', 1)); for (let y = 14; y < H; y += 16) add(path(`M0 ${y}H${W}`, '#cbd5e1', 1));
      const x = 10 + (s.lng - 68) / 29 * (W - 20), y = H - 6 - (s.lat - 8) / 29 * (H - 24), p = frac(t * (0.7 + s.kmph / 60));
      add(circle(x, y, 4 + p * 14, 'none', { stroke:'#e11d48', opacity:1 - p }), path(`M${x} ${y}c-9 -11 -7 -17 0 -17s9 6 0 17Z`, 'none', 0, '#e11d48'), circle(x, y - 11, 2.5, '#fff'));
      add(text(4, 11, `${(+s.lat).toFixed(2)}, ${(+s.lng).toFixed(2)}`, '#17203a', 'start'), text(W - 4, H - 4, s.kmph + ' km/h', '#17203a', 'end')); break; }
    case 'tcs3200': { const c = `rgb(${s.r},${s.g},${s.b})`; add(rect(mid - 22, 14, 44, 40, c, { rx:4, stroke:'#334155' }), circle(16, 34, 6, '#fff', { stroke:'#334155', style:`filter:drop-shadow(0 0 6px ${c})` }), path(`M24 34H${mid - 24}`, c, 3, 'none', { 'stroke-dasharray':'5 4', 'stroke-dashoffset':-t * 25 })); tag('RGB'); break; }
    case 'hx711': case 'fsr': { const k = type === 'hx711' ? s.g / 5000 : s.force / 100, size = 10 + k * 22, y = k ? 46 - size + k * 4 : 4 + wave(2) * 2;
      add(rect(mid - 34, 46 + k * 4, 68, 6, '#475569'), rect(mid - 3, 52 + k * 4, 6, 8 - k * 4, '#94a3b8'), rect(mid - size / 2 - 4, y, size + 8, size, k ? '#92400e' : '#d6d3d1', { rx:3 }));
      tag(type === 'hx711' ? s.g + ' g' : s.force + '%'); break; }
    case 'flex': add(rect(8, 36, 14, 18, '#334155'), path(`M22 45Q${mid} 45 ${W - 20 - s.bend / 3} ${45 - s.bend / 2.4}`, '#b45309', 7)); tag(s.bend + '°'); break;
    case 'fingerprint': { add(rect(mid - 22, 8, 44, 50, '#1e293b', { rx:6 }));
      if (s.on) { for (let r = 4; r <= 18; r += 4) add(el('ellipse', { cx:mid, cy:34, rx:r, ry:r * 1.25, fill:'none', stroke:'#38bdf8', 'stroke-dasharray':'14 3' })); add(rect(mid - 21, 10 + frac(t * 0.8) * 45, 42, 2.5, '#22c55e')); }
      add(text(W - 4, 11, s.on ? (s.known ? 'ID ' + s.id : 'unknown') : 'no finger', s.on && !s.known ? '#b5163a' : '#17203a', 'end')); break; }
    case 'rfid': { const x = s.on ? 46 : W - 40; add(rect(8, 18, 26, 34, '#1d4ed8', { rx:3 }));
      for (let i = 0; i < 3; i++) { const p = frac(t + i / 3); add(path(`M${36 + p * 16} ${35 - 6 - p * 10}q${6 + p * 4} ${6 + p * 10} 0 ${12 + p * 20}`, s.on ? '#16a34a' : '#94a3b8', 1.5, 'none', { opacity:1 - p })); }
      add(rect(x + 8, 22, 30, 24, ['#f59e0b','#10b981','#8b5cf6'][s.card - 1], { rx:4 }), text(x + 23, 38, s.card, '#fff')); tag(s.on ? 'CARD ' + s.card : 'no card'); break; }
    case 'acs712': case 'voltage': { const k = type === 'acs712' ? (s.amp + 5) / 10 : s.volts / 25, a = Math.PI * (1 + k);
      add(path(`M${mid - 36} 54A36 36 0 0 1 ${mid + 36} 54`, '#475569', 4), path(`M${mid} 54L${mid + Math.cos(a) * 31} ${54 + Math.sin(a) * 31}`, '#e11d48', 3), circle(mid, 54, 4, '#0f172a'));
      tag(type === 'acs712' ? s.amp + ' A' : s.volts + ' V'); break; }
    case 'zmpt': { let d = 'M6 36'; for (let x = 6; x <= W - 6; x += 3) d += ` L${x} ${36 - Math.sin(x / 9 - t * 9) * s.vac / 250 * 20}`; add(path(`M6 36H${W - 6}`, '#94a3b8', 1), path(d, '#7c3aed', 2)); tag(s.vac + ' V AC'); break; }
    case 'pot': { const a = Math.PI * (0.75 + s.pos / 100 * 1.5); add(circle(mid, 34, 22, '#334155', { stroke:'#0f172a', 'stroke-width':3 }), path(`M${mid} 34L${mid + Math.cos(a) * 19} ${34 + Math.sin(a) * 19}`, '#facc15', 4)); tag(s.pos + '%'); break; }
    case 'button': add(rect(mid - 26, 36, 52, 18, '#475569', { rx:3 }), rect(mid - 14, s.on ? 30 : 20, 28, s.on ? 8 : 18, '#dc2626', { rx:4 })); tag(s.on ? 'PRESSED' : 'released'); break;
  }
  return out;
}

root.Effects = { scene, H };
})(this);
