// Portico ends that lead into the portico next door, where the neighbour still has a whole wall: from one side an arch one
// can see through, and nobody gets through it. Data only, the whole city at once. Used by test/muri.mjs.
import fs from 'node:fs';
export function blindEnds(root) {
  const read = f => JSON.parse(fs.readFileSync(new URL(f, root))), all = [], walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v?.p && v.w) all.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  walk(read('data/landmarks.json')); for (const f of fs.readdirSync(new URL('data/t/', root))) walk(read('data/t/' + f));
  const inside = (x, z, r) => r.reduce((v, a, i) => { const c = r[(i + r.length - 1) % r.length]; return (a[1] > z) !== (c[1] > z) && x < (c[0] - a[0]) * (z - a[1]) / (c[1] - a[1]) + a[0] ? !v : v; }, false);
  const floor = (b, x, z) => b.gf?.f.some(p => inside(x, z, p[0]) && !p.slice(1).some(h => inside(x, z, h)));
  const porches = all.filter(b => b.gf), out = [];
  for (const b of porches) for (const [ri, i, u0, u1, t] of b.gf.o) { if (t !== 2) continue;
    const r = b.p[ri], a = r[i], c = r[(i + 1) % r.length], L = Math.hypot(c[0] - a[0], c[1] - a[1]), dx = (c[0] - a[0]) / L, dz = (c[1] - a[1]) / L, u = (u0 + u1) / 2, x = a[0] + dx * u, z = a[1] + dz * u;
    const side = floor(b, x - dz * .5, z + dx * .5) ? 1 : -1, X = x + dz * .6 * side, Z = z - dx * .6 * side;      // across the opening
    for (const n of porches) { if (n === b || !floor(n, X, Z)) continue;
      const shut = n.p.some((ring, rj) => ring.some((p, j) => { const q = ring[(j + 1) % ring.length], M = Math.hypot(q[0] - p[0], q[1] - p[1]), s = ((x - p[0]) * (q[0] - p[0]) + (z - p[1]) * (q[1] - p[1])) / M;
        return s > 0 && s < M && Math.abs((x - p[0]) * (q[1] - p[1]) - (z - p[1]) * (q[0] - p[0])) / M < .25 && !n.gf.o.some(o => o[0] === rj && o[1] === j && s > o[2] - .05 && s < o[3] + .05); }));
      if (shut) out.push({ x: +x.toFixed(1), z: +z.toFixed(1), from: b.id ?? 'house', into: n.id ?? 'house' }); }
  }
  return out;
}
