// Moves the two thin buildings that made up the Via Ugo Bassi front of Palazzo d'Accursio (OSM ways 1378352710 and
// 149040751) from the generic tiles to data/landmarks.json, so that the hand-made front (lib/salaborsa-north.js) replaces
// them. Needed only when the data was built before they were listed in lib/places-ids.js; running it twice is harmless.
import fs from 'node:fs';
const load = f => JSON.parse(fs.readFileSync(f)), L = load('data/landmarks.json'), file = 'data/t/-1_-1.json', T = load(file), F = load('data/far.json');
const WANT = { 1378352710: [[-114.6, -128.7], [-114.2, -131.3], [-63.2, -118.6]], 149040751: [[-63.6, -116], [-63.2, -118.6], [-49.9, -115.3]] };
const has = (ring, pts) => pts.every(p => ring.some(q => q[0] === p[0] && q[1] === p[1]));
for (const [id, pts] of Object.entries(WANT)) {
  let moved = 0, far = 0;
  for (const s of Object.values(T)) { const i = s.b.findIndex(b => has(b.p[0], pts)); if (i < 0) continue; const [o] = s.b.splice(i, 1); if (!L.some(b => b.id === +id)) L.push({ id: +id, r: o.r, k: o.k, h: o.h, st: 0, p: o.p, w: o.w }); moved++; }
  // the far silhouette of the same ring (decimetres from the corner of its 500 m tile)
  for (const [k, v] of Object.entries(F)) { const [a, b] = k.split(',').map(Number), ox = a * 500, oz = b * 500;
    const i = v.b.findIndex(q => pts.every(p => { for (let j = 3; j < q.length - 1; j += 2) if (Math.abs(q[j] - (p[0] - ox) * 10) < 6 && Math.abs(q[j + 1] - (p[1] - oz) * 10) < 6) return true; return false; }));
    if (i >= 0) { v.b.splice(i, 1); far++; } }
  console.log(id, 'tile', moved, 'far', far);
}
fs.writeFileSync('data/landmarks.json', JSON.stringify(L)); fs.writeFileSync(file, JSON.stringify(T)); fs.writeFileSync('data/far.json', JSON.stringify(F));

// The street furniture baked in front of that wall: the generic pool where the Fontana Vecchia is, and the café terrace
// and planters that stood across the door of Sala Borsa (and against the fountain).
{ const file = 'data/props/-1_-1.json', D = load(file), NE = [-49.9, -115.3], NW = [-114.2, -131.3], L = Math.hypot(NW[0] - NE[0], NW[1] - NE[1]), du = [(NW[0] - NE[0]) / L, (NW[1] - NE[1]) / L];
  const GONE = new Set(['pool', 'table', 'chair', 'parasol', 'planter', 'menu', 'crate', 'box', 'flowers', 'fountain', 'bike', 'rack']); let n = 0;
  for (const [k, q] of Object.entries(D)) { const [i, j] = k.split(',').map(Number);
    for (const [type, a] of Object.entries(q.p || {})) { if (!GONE.has(type)) continue; const keep = [];
      for (let p = 0; p < a.length; p += 4) { const x = i * 500 + a[p] / 100 - NE[0], z = j * 500 + a[p + 1] / 100 - NE[1], u = x * du[0] + z * du[1], w = -x * du[1] + z * du[0];
        if (u > 30 && u < 50.5 && w > -1 && w < 6) n++; else keep.push(...a.slice(p, p + 4)); }
      q.p[type] = keep; } }
  console.log('props removed', n); fs.writeFileSync(file, JSON.stringify(D)); }
