// Moves the porticoed building round Piazza Scaravilli (OSM relation 2005836) from the generic tiles to data/landmarks.json, with its real open ground floor.
// Needed only when the data was built before the building was listed in lib/places-ids.js; running it twice is harmless.
import fs from 'node:fs';
import { monumentGroundFloor } from '../lib/places-ids.js';
const ID = 2005836, X = 744.8, Z = -390.5, load = f => JSON.parse(fs.readFileSync(f)), L = load('data/landmarks.json'), file = 'data/t/0_-1.json', T = load(file), l = T['1,-1'].b, i = l.findIndex(b => b.p[0].some(q => q[0] === X && q[1] === Z) && b.p.length === 2);
let b = L.find(b => b.id === ID); if (i >= 0) { const [o] = l.splice(i, 1); b = { id: ID, r: o.r, k: o.k, h: o.h, st: 0, p: o.p, w: o.w }; L.push(b); fs.writeFileSync(file, JSON.stringify(T)); }
monumentGroundFloor(b); fs.writeFileSync('data/landmarks.json', JSON.stringify(L));
const F = load('data/far.json'), c = F['1,-1'].b, x = Math.round((X-500)*10), z = Math.round((Z+500)*10), k = c.findIndex(q => { for (let j = 3; j < q.length-1; j += 2) if (Math.abs(q[j]-x) < 3 && Math.abs(q[j+1]-z) < 3 && q.length > 15) { return q.some((v, n) => n > 2 && (n-3)%2 === 0 && Math.abs(v-2221) < 3 && Math.abs(q[n+1]-1611) < 3); } return false; });
if (k >= 0) { console.log('far', JSON.stringify(c[k])); c.splice(k, 1); fs.writeFileSync('data/far.json', JSON.stringify(F)); } console.log('tile', i, 'far', k);
