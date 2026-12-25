// Moves Palazzo degli Strazzaroli (OSM way 149034542, mapped as a shop and so drawn like a shed) from the generic tiles to
// data/landmarks.json: its front is drawn by hand (lib/places-ravegnana.js), and it has no portico.
// Needed only when the data was built before the building was listed in lib/places-ids.js; running it twice is harmless.
import fs from 'node:fs';
const ID = 149034542, AT = [262.1, -41.2], load = f => JSON.parse(fs.readFileSync(f)), is = p => Math.abs(p[0] - AT[0]) < .25 && Math.abs(p[1] - AT[1]) < .25;
const L = load('data/landmarks.json');
if (!L.some(b => b.id === ID)) for (const name of fs.readdirSync('data/t')) {
  const file = 'data/t/' + name, T = load(file);
  for (const [key, tile] of Object.entries(T)) {
    const i = (tile.b || []).findIndex(b => b.p[0].some(is) && b.k === 'plain'); if (i < 0) continue;
    const [o] = tile.b.splice(i, 1); L.push({ id: ID, r: o.r, k: 'palazzo', h: 18, st: 0, p: o.p, w: o.w });
    fs.writeFileSync(file, JSON.stringify(T)); fs.writeFileSync('data/landmarks.json', JSON.stringify(L)); console.log('tile', file, key);
    const F = load('data/far.json'), c = F[key]?.b, [kx, kz] = key.split(',').map(Number), x = Math.round((AT[0] - kx * 500) * 10), z = Math.round((AT[1] - kz * 500) * 10);
    const k = c ? c.findIndex(q => q.some((v, n) => n >= 3 && (n - 3) % 2 === 0 && Math.abs(v - x) < 3 && Math.abs(q[n + 1] - z) < 3) && q.length >= 3 + 12) : -1;
    if (k >= 0) { console.log('far', JSON.stringify(c[k])); c.splice(k, 1); fs.writeFileSync('data/far.json', JSON.stringify(F)); }
  }
}
