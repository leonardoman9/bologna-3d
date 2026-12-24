// Usage: node tools/patch-galliera.mjs <data-dir>
// Takes out of the generic city what lib/places-galliera.js draws: the block standing for Porta Galliera, the little "houses"
// that are really ruins in its moat, and the two full-height pieces of city wall beside it. Running it twice changes nothing.
import fs from 'node:fs';
const dir = process.argv[2], read = f => JSON.parse(fs.readFileSync(`${dir}/${f}.json`)), write = (f, d) => fs.writeFileSync(`${dir}/${f}.json`, JSON.stringify(d));
// first corner of each
const OUT = [[127.3,-1136.7], [144.1,-1160.2], [147.2,-1160.5], [136.8,-1151.9], [144.9,-1153], [149.9,-1154.2], [165.5,-1143.6], [132.9,-1154]];
const centre = r => [r.reduce((s, p) => s + p[0], 0)/r.length, r.reduce((s, p) => s + p[1], 0)/r.length];
const T = read('t/0_-2'), t = T['0,-3'], gone = [];
t.b = t.b.filter(b => { const q = b.p[0][0]; if (!OUT.some(o => Math.hypot(o[0]-q[0], o[1]-q[1]) < .3)) return true; gone.push(centre(b.p[0])); return false; });
const far = read('far'), F = far['0,-3'], before = F.b.length;
F.b = F.b.filter(b => { const r = []; for (let i = 3; i < b.length; i += 2) r.push([b[i]/10, -1500 + b[i+1]/10]); const c = centre(r); return !gone.some(g => Math.hypot(g[0]-c[0], g[1]-c[1]) < 2.5); });
write('t/0_-2', T); write('far', far); console.log('buildings', gone.length, 'far', before - F.b.length);
