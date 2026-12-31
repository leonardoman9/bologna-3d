// node test/far-traffic.mjs — the pretend traffic far off (lib/far-traffic.js) and its data (data/traffic-far.bin), without
// a browser.
import { readFileSync } from 'node:fs';
import { read, UNIT } from '../lib/far-data.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
const file = readFileSync(new URL('../data/traffic-far.bin', import.meta.url)), D = read(file.buffer.slice(file.byteOffset, file.byteOffset + file.length));

// ---- the data
check('strade grandi di tutta la città', D.n > 4000 && D.m > 20000 && file.length < 300000, `${D.n} tratti, ${D.m} punti, ${file.length} byte`);
const endX = (i, end) => D.p[(D.first[i] + (end ? D.count[i] - 1 : 0)) * 2] * UNIT, endZ = (i, end) => D.p[(D.first[i] + (end ? D.count[i] - 1 : 0)) * 2 + 1] * UNIT;
let wrong = 0, apart = 0, none = 0, ways = 0;
for (let i = 0; i < D.n; i++) for (const [list, lanes, end] of [[D.nextB, D.lf, 1], [D.nextA, D.lb, 0]]) {
  if (!lanes[i]) { if (list[i] !== -1) wrong++; continue; }
  ways++; const v = list[i]; if (v < 0) { none++; continue; }
  const j = v >> 1, back = v & 1; if (!(back ? D.lb : D.lf)[j]) wrong++;
  if (Math.hypot(endX(j, back ? 1 : 0) - endX(i, end), endZ(j, back ? 1 : 0) - endZ(i, end)) > 1) apart++;
}
check('nessun tratto successivo contro un senso unico', wrong === 0, `${wrong}`);
check('il tratto successivo comincia dove finisce questo', apart === 0, `${apart}`);
check('quasi tutte le strade continuano', none < ways * .1, `${none} senza seguito su ${ways}`);

console.log(failed ? `${failed} falliti` : 'tutto a posto');
process.exit(failed ? 1 : 0);
