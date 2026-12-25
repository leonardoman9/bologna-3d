// Wall lanterns that hang in mid-air go back onto the nearest house front, or out. A lantern (type 1 in data/lamps.json)
// is recorded at the point where its bracket meets a wall; some are metres from any wall (squares, gaps in the outlines).
// Idempotent. Usage: node tools/patch-lanterns.mjs [data dir]; run again after tools/build-lamps.mjs.
import fs from 'node:fs';
const data = process.argv[2] || 'data', CELL = 16, ARM = .62, TOUCH = .9, REACH = 12;
const edges = new Map(), rings = [];
function building(b) {
  for (const r of b.p || []) { rings.push(r);
    for (let i = 0; i < r.length; i++) { const e = [r[i], r[(i + 1) % r.length], r];
      const [a, c] = e; for (let x = Math.floor(Math.min(a[0], c[0]) / CELL); x <= Math.floor(Math.max(a[0], c[0]) / CELL); x++) for (let z = Math.floor(Math.min(a[1], c[1]) / CELL); z <= Math.floor(Math.max(a[1], c[1]) / CELL); z++) { const k = `${x},${z}`; (edges.get(k) || edges.set(k, []).get(k)).push(e); } } }
}
for (const f of fs.readdirSync(`${data}/t`)) for (const t of Object.values(JSON.parse(fs.readFileSync(`${data}/t/${f}`)))) t.b?.forEach(building);
Object.values(JSON.parse(fs.readFileSync(`${data}/landmarks.json`))).forEach(building);
const inside = (r, x, z) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
function nearest(x, z) {
  let best = null;
  for (let i = Math.floor((x - REACH) / CELL); i <= Math.floor((x + REACH) / CELL); i++) for (let j = Math.floor((z - REACH) / CELL); j <= Math.floor((z + REACH) / CELL); j++) for (const [a, b, r] of edges.get(`${i},${j}`) || []) {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1) continue;
    const t = Math.max(.6 / L, Math.min(1 - .6 / L, ((x - a[0]) * dx + (z - a[1]) * dz) / (L * L))), px = a[0] + t * dx, pz = a[1] + t * dz, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, x: px, z: pz, nx: -dz / L, nz: dx / L, r };
  }
  return best;
}
const file = `${data}/lamps.json`, J = JSON.parse(fs.readFileSync(file)), L = J.lamps, out = [], cell = (x, z) => `${Math.floor(x / 250)},${Math.floor(z / 250)}`;
const hung = new Set(); let kept = 0, moved = 0, gone = 0;
for (let j = 0; j < L.length; j += 7) {
  const q = L.slice(j, j + 7), x = q[1] / 10, z = q[2] / 10;
  if ((q[0] & 7) !== 1) { out.push(...q); continue; }
  const n = nearest(x, z);
  if (n && n.d <= TOUCH) { kept++; hung.add(`${Math.round(x / 3)},${Math.round(z / 3)}`); out.push(...q); continue; }
  // the side of the wall that is outdoors is where the lantern sticks out
  if (n && cell(n.x, n.z) === cell(x, z)) {
    const s = inside(n.r, n.x + n.nx * .3, n.z + n.nz * .3) ? -1 : 1, nx = n.nx * s, nz = n.nz * s, key = `${Math.round(n.x / 3)},${Math.round(n.z / 3)}`;
    if (!inside(n.r, n.x + nx * .3, n.z + nz * .3) && !hung.has(key)) {
      hung.add(key); moved++; q[1] = Math.round(n.x * 10); q[2] = Math.round(n.z * 10); q[3] = ((Math.round(Math.atan2(-nx, -nz) / (2 * Math.PI) * 64) % 64) + 64) % 64; out.push(...q); continue;
    }
  }
  gone++;
}
J.lamps = out; fs.writeFileSync(file, JSON.stringify(J));
console.log({ lanterns: kept + moved + gone, onTheirWall: kept, movedToAFront: moved, removed: gone });
