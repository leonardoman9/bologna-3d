// node test/piani.mjs — the floors underground without a browser, in a few seconds: every stair can be walked from one end
// to the other, and from the entrance underpass one reaches every level. It does not see what is drawn: look at that.
import { registerHooks } from 'node:module';
import * as P from '../lib/binari-plan.js';
// (the engine's own modules import 'three' by name, as the page's import map does)
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: new URL('../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(name, context) });
const { Geo } = await import('../lib/geo.js');
const { stationStorey } = await import('../lib/binari-storey.js');

let failed = 0; const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };

const bad = [];
for (const [i, S] of P.STAIRS.entries()) {
  const mid = (S.b0 + S.b1) / 2, way = Math.sign(S.a1 - S.a0), pos = a => S.axis === 'u' ? [a, mid] : [mid, a];
  let y = S.y0, ok = true;
  for (let a = S.a0 - way * .3; ok && (S.a1 - a) * way > -.3; a += way * .2) { const f = P.floorAt(...pos(a), y); if (f === null || Math.abs(f - P.stairY(S, a)) > .35) ok = false; else y = f; }
  if (!ok) bad.push(i);
}
check('ogni scala si percorre da un capo all\'altro', !bad.length, bad.length ? 'no: ' + bad.join(' ') : P.STAIRS.length + ' scale');

// flood from the east underpass, as one walks (canStand, a step at a time)
const STEP = .5, seen = new Set(), levels = new Set(), queue = [[-12, 50, P.LEVEL.under]];
const key = (u, d, y) => `${Math.round(u / STEP)},${Math.round(d / STEP)},${Math.round(y)}`;
seen.add(key(...queue[0]));
while (queue.length) {
  const [u, d, y] = queue.pop();
  for (const [du, dd] of [[STEP, 0], [-STEP, 0], [0, STEP], [0, -STEP]]) {
    const U = u + du, D = d + dd, f = P.floorAt(U, D, y); if (f === null || !P.canStand(U, D, f, .2)) continue;
    const k = key(U, D, f); if (seen.has(k)) continue; seen.add(k); queue.push([U, D, f]);
    for (const [n, v] of Object.entries(P.LEVEL)) if (Math.abs(f - v) < .05) levels.add(n);
  }
}
const wanted = ['under', 'kiss', 'hall', 'av', 'top'];
check('dal sottopassaggio si arriva a ogni piano', wanted.every(n => levels.has(n)), 'raggiunti: ' + [...levels].join(' ') + `, ${seen.size} celle`);
const reached = (u, d, y) => seen.has(key(u, d, y));
const islands = [P.FIRST, ...P.ISLANDS].filter(p => !P.STAIRS.some(S => S.platform === p && reached(...(S.axis === 'u' ? [S.a1, Math.round((S.b0 + S.b1) / 2 / STEP) * STEP] : [(S.b0 + S.b1) / 2, S.a1]), S.y1)));
check('dal sottopassaggio si sale a ogni banchina', !islands.length, islands.map(p => p.tracks).join(', '));
const blind = P.STAIRS.filter(S => S.surf || S.street).filter(S => { const m = (S.b0 + S.b1) / 2, up = Math.sign(S.a1 - S.a0); return [S.a0 - up * 3, S.a0, (S.a0 + S.a1) / 2].some(a => !P.seesUp(S, ...(S.axis === 'u' ? [a, m] : [m, a]), P.stairY(S, a))); });
check('dai piedi di ogni uscita si disegna ciò che c\'è sopra', !blind.length, blind.map(S => P.STAIRS.indexOf(S)).join(' '));

// ---- the engine's floors by height (geo.floor(x, z, y)), on flat ground with the station's level zero at the street
{
  const geo = new Geo(); geo.floor = (x, z, y) => y === undefined ? 0 : geo.level(x, z, y, 0);
  const S = geo.addStorey(stationStorey(0, () => 0)), at = (u, d, y) => geo.floor(...P.at(u, d), y);
  const near = (a, b) => Math.abs(a - b) < .06;
  check('geo.floor senza quota: la strada', at(-97, 50) === 0);
  check('sopra un sottopassaggio si sta in strada, dentro sul suo pavimento', near(at(-97, 50, .1), 0) && near(at(-97, 50, P.LEVEL.under + .3), P.LEVEL.under), at(-97, 50, .1) + ' / ' + at(-97, 50, P.LEVEL.under + .3));
  check('piani uno sull\'altro (Kiss&Ride, sala, binari AV): ognuno il suo', [P.LEVEL.kiss, P.LEVEL.hall, P.LEVEL.av].every(l => near(at(-70, 122, l + .4), l)), [P.LEVEL.kiss, P.LEVEL.hall, P.LEVEL.av].map(l => at(-70, 122, l + .4).toFixed(2)).join(' '));
  const holes = P.STAIRS.filter(S => S.surf).filter(s => { const a = s.a0 + (s.a1 - s.a0) * .4, m = (s.b0 + s.b1) / 2, q = s.axis === 'u' ? [a, m] : [m, a]; return !near(at(...q, s.y1 + .1), P.stairY(s, a)); });
  check('dall\'alto di ogni apertura si scende sulla scala, non sul pavimento di sopra', !holes.length, holes.map(s => P.STAIRS.indexOf(s)).join(' '));
  check('sotto terra è sotto terra, in strada no', geo.below(...P.at(-97, 50), P.LEVEL.under + 1, 0) === S && !geo.below(...P.at(-97, 50), 1, 0) && !geo.below(...P.at(-97, 250), -3, 0));
  const w = geo.addWall([0, -5], [0, 5]), deep = geo.addWall([4, -5], [4, 5], 0, null, -9, -5);
  check('un muro di strada non ferma chi è sotto, uno di sotto non ferma la strada', geo.move(-1, 0, 2, 0, .3)[0] < 0 && geo.move(-1, 0, 2, 0, .3, -4)[0] > .9 && geo.move(3, 0, 2, 0, .3)[0] > 4.9 && geo.move(3, 0, 2, 0, .3, -7)[0] < 4);
}

console.log(failed ? `\n${failed} prove fallite` : '\ntutto a posto'); process.exit(failed ? 1 : 0);
