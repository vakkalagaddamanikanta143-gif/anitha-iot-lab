// Wire shapes and the VCC / GND extension.
const assert = require('assert');
const Art = require('../public/js/art.js');
const { createRunner, createCircuit } = require('../public/js/sim.js');
const points = d => d.slice(1).split('L').map(s => s.split(' ').map(Number));
const ends = [[0, 0, 1], [0, 0, -1], [0, 0, 0], [0, 0, 'up']];
for (const [, , s1] of ends) for (const [, , s2] of ends) for (const [x, y] of [[200, 90], [-150, 40], [30, -220], [0, 100], [100, 0], [7, 3]]) {
  for (const style of ['90', '45', 'straight']) {
    const d = Art.wire([100, 100, s1], [100 + x, 100 + y, s2], style, 3), p = points(d);
    assert(!/NaN|undefined/.test(d), d);
    assert.deepStrictEqual([p[0], p.at(-1)], [[100, 100], [100 + x, 100 + y]], style + ' ' + d);
    if (style !== 'straight') for (let i = 1; i < p.length; i++) {
      const dx = Math.abs(p[i][0] - p[i - 1][0]), dy = Math.abs(p[i][1] - p[i - 1][1]);
      assert(dx < 0.2 || dy < 0.2 || (style === '45' && Math.abs(dx - dy) < 0.2), `${style} ${s1} ${s2}: ${d}`);
    }
  }
}
console.log('PASS wires use only straight, 90 and 45 degree segments');

const design = { parts:[{ id:'b', type:'uno' }, { id:'x', type:'powerrail' }, { id:'i', type:'ir' }, { id:'f', type:'flame' }, { id:'p', type:'pir' }],
  wires:[['b.5V', 'x.VCCIN'], ['b.GND', 'x.GNDIN'], ['i.VCC', 'x.VCC1'], ['i.GND', 'x.GND1'], ['f.VCC', 'x.VCC2'], ['f.GND', 'x.GND2'], ['p.VCC', 'x.VCC8'], ['p.GND', 'x.GND8'], ['i.OUT', 'b.D2']] };
const r = createRunner('void setup(){ Serial.begin(9600); pinMode(2, INPUT); } void loop(){ Serial.println(digitalRead(2)); delay(100); }', design);
for (let t = 0; t < 200; t += 16) r.step(t);
const view = r.circuit.refresh();
assert.strictEqual(r.error, null);
assert(['i', 'f', 'p'].every(id => view.get(id).powered), 'all sensors powered through the extension');
assert(r.circuit.serial().startsWith('1'));
const short = createCircuit({ parts:design.parts, wires:[['b.5V', 'x.VCC3'], ['x.VCCIN', 'x.GNDIN'], ['b.GND', 'x.GND4']] });
assert(short.staticCheck().errors.some(e => /Short circuit/.test(e)));
console.log('PASS VCC / GND extension powers several sensors and reports shorts');
