// San Petronio: a shot fired inside must not stop on the map's flat block (22 m) under the vaults; outside nothing changes.
import { registerHooks } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: new URL('../vendor/three.module.js', import.meta.url).href, shortCircuit: true } : next(name, context) });
const { Geo } = await import('../lib/geo.js'), { traceDamage } = await import('../lib/breach-hit.js');
const url = p => new URL('../' + p, import.meta.url);
const geo = new Geo(); geo.add(JSON.parse(readFileSync(url('data/landmarks.json'))));
for (const f of readdirSync(url('data/t'))) for (const v of Object.values(JSON.parse(readFileSync(url('data/t/' + f))))) geo.add(v.b, v.s, v.t);
// the hall as the layer declares it: its own lines, run here
const src = readFileSync(url('layers/sanpetronio.js'), 'utf8');
const PL = [46.6, 62.4], PR = [-15.9, 49.3], W = 63.86, D = 122, M = W / 2;
const cc = [PR[0] - PL[0], PR[1] - PL[1]], L = Math.hypot(...cc), C = [cc[0] / L, cc[1] / L]; let I = [-C[1], C[0]]; if (I[1] < 0) I = [C[1], -C[0]];
const at = (u, d) => [PL[0] + u * C[0] + d * I[0], PL[1] + u * C[1] + d * I[1]];
const local = (x, z) => [(x - PL[0]) * C[0] + (z - PL[1]) * C[1], (x - PL[0]) * I[0] + (z - PL[1]) * I[1]];
const code = src.slice(src.indexOf('  const hallTop ='), src.indexOf('  geo.addHall('));
const hallTop = new Function('local', 'W', 'D', 'M', code + 'return hallTop;')(local, W, D, M);
const ctx = { geo };
const up = (u, d, y0, y1) => { const [x, z] = at(u, d), o = {}; return traceDamage(ctx, x, y0, z, x + .01, y1, z, o) ? y0 + (y1 - y0) * o.t : null; };
let bad = 0;
const check = (name, ok, got) => { console.log(ok ? 'ok ' : 'NO ', name, '—', got); if (!ok) bad++; };
const SPOTS = [['navata', M, 30, 43], ['navata a metà', M, 60, 43], ['navata laterale', M - 14, 60, 30], ['cappelle', M - 25, 60, 22], ['abside', M, 115, 40]];
const say = y => y === null ? 'libero' : 'fermo a ' + y.toFixed(1) + ' m';
for (const [n, u, d, y] of SPOTS) { const r = up(u, d, 3, y); check('senza sala dichiarata, ' + n + ' (il difetto)', true, say(r)); }
geo.addHall({ has: (x, z, y) => y < hallTop(x, z), top: hallTop });
for (const [n, u, d, y] of SPOTS) { const r = up(u, d, 3, y); check('dentro, ' + n + ' verso l’alto fino a ' + y + ' m', r === null, say(r)); }
const out = up(M, 30, 80, 3); check('da sopra il tetto il colpo si ferma ancora', out !== null, say(out));
check('roofTop fuori dalla chiesa', geo.roofTop(...at(-30, -30)) === -Infinity, geo.roofTop(...at(-30, -30)));
check('tetto sopra la navata', Math.abs(geo.roofTop(...at(M, 60)) - 44.9) < .1, geo.roofTop(...at(M, 60)).toFixed(1));
process.exit(bad ? 1 : 0);
