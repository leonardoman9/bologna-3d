// What is left of a wall between holes does not stand on its own: a piece that touches nothing, or a tongue narrower
// than THIN, falls with the rest. The result is more holes of the same wall (kind 'crumb'), so the drawing, the brick
// sections and the collision all lose it together. Coordinates are those of the wall: u along it, y up.
const CELL = .08, THIN = 4, LONG = .35;      // THIN cells: what is narrower than .32 m is a sliver if it is also LONG
// A hole somebody fits through is a way through: a low course left under it that would stop them falls too, down to the
// floor. STEP_UP: where a walker on that floor meets walls (lift + .4, layers/controls.js). SILL: the highest lip that
// goes (a step, not a window sill). WIDE: a walker is .8 m across. TALL: how high the hole must reach.
const STEP_UP = .4, SILL = .5, WIDE = .84, TALL = 1, ROWS = [.75, .62, .5];

const ringsOf = p => !p?.length ? [] : typeof p[0][0] === 'number' ? [p] : p.flatMap(ringsOf);
const inside = (rings, u, y) => {
  let c = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && u < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  return c;
};

// the stretches of the row at height y that lie in any of the holes
function across(holes, y) {
  const out = [];
  for (const h of holes) {
    if (y < h.v0 || y > h.v1) continue;
    const xs = [];
    for (const r of h.rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y)) xs.push(r[i][0] + (y - r[i][1]) / (r[j][1] - r[i][1]) * (r[j][0] - r[i][0]));
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) out.push([xs[i], xs[i + 1]]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out.reduce((all, s) => { const last = all[all.length - 1]; if (last && s[0] <= last[1] + .01) last[1] = Math.max(last[1], s[1]); else all.push([s[0], s[1]]); return all; }, []);
}
// the lips to break away under the holes wide and low enough to be walked through, on each floor the wall passes
function lips(holes, floors, y0, y1) {
  const out = [];
  for (const floor of floors) {
    if (floor < y0 - .05 || floor + TALL > y1) continue;
    const open = across(holes, floor + STEP_UP).filter(([a, b]) => b - a >= WIDE);      // walked through as it is
    for (const up of ROWS) for (const [a, b] of across(holes, floor + up)) {
      if (b - a < WIDE || open.some(([c, d]) => c < b && d > a) || out.some(o => o.floor === floor && a < o.u1 && b > o.u0)) continue;
      const over = holes.filter(h => h.u1 > a && h.u0 < b && h.v1 > floor && h.v0 < floor + up);
      const low = Math.min(...over.map(h => h.v0)), high = Math.max(...over.map(h => h.v1));
      if (low <= floor + .02 || low > floor + SILL || high < floor + TALL) continue;
      out.push({ floor, u0: a, u1: b, v0: Math.max(y0, floor - .012), v1: floor + up });
    }
  }
  return out;
}

// `corners`: the ends of the wall turn into another face that holds them (the outside of a house). `floors`: the heights
// somebody walks at along this wall.
export function crumble(openings, len, y0, y1, corners = false, floors = []) {
  if (!(len > .1) || !(y1 > y0)) return [];
  const holes = [];
  let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
  for (const o of openings) {
    if (!o || o.through === false || o.kind === 'crumb') continue;
    const rings = ringsOf(o.polygon); if (!rings.length) continue;
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const r of rings) for (const [u, y] of r) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, y); v1 = Math.max(v1, y); }
    holes.push({ rings, u0, u1, v0, v1 });
    if (!o.door) { a0 = Math.min(a0, u0); a1 = Math.max(a1, u1); b0 = Math.min(b0, v0); b1 = Math.max(b1, v1); }      // a doorway alone breaks nothing
  }
  if (!(a1 > a0)) return [];
  const out = [];
  for (const { u0: a, u1: b, v0: c, v1: d } of lips(holes, floors, y0, y1)) {
    const polygon = [[Math.max(0, a), c], [Math.min(len, b), c], [Math.min(len, b), d], [Math.max(0, a), d]];
    out.push({ kind: 'crumb', through: true, polygon });
    holes.push({ rings: [polygon], u0: polygon[0][0], u1: polygon[1][0], v0: c, v1: d });
    b0 = Math.min(b0, c);
  }
  const u0 = Math.max(0, a0 - .5), u1 = Math.min(len, a1 + .5), v0 = Math.max(y0, b0 - .5), v1 = Math.min(y1, b1 + .5);
  const nu = Math.max(1, Math.round((u1 - u0) / CELL)), ny = Math.max(1, Math.round((v1 - v0) / CELL)), du = (u1 - u0) / nu, dy = (v1 - v0) / ny;
  const solid = new Uint8Array(nu * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nu; i++) {
    const u = u0 + (i + .5) * du, y = v0 + (j + .5) * dy;
    solid[j * nu + i] = holes.some(h => u >= h.u0 && u <= h.u1 && y >= h.v0 && y <= h.v1 && inside(h.rings, u, y)) ? 0 : 1;
  }
  // a cell is sturdy if it lies in a solid square THIN cells wide; where the window stops short of the wall's end, the
  // wall goes on beyond it
  const openL = corners || u0 > .001, openR = corners || u1 < len - .001, openB = v0 > y0 + .001, openT = v1 < y1 - .001;
  const at = (i, j) => i < 0 ? openL : i >= nu ? openR : j < 0 ? openB : j >= ny ? openT : solid[j * nu + i] === 1;
  const sturdy = new Uint8Array(nu * ny);
  for (let j = 1 - THIN; j < ny; j++) for (let i = 1 - THIN; i < nu; i++) {
    let full = true;
    for (let y = 0; y < THIN && full; y++) for (let x = 0; x < THIN; x++) if (!at(i + x, j + y)) { full = false; break; }
    if (full) for (let y = Math.max(0, j); y < Math.min(ny, j + THIN); y++) for (let x = Math.max(0, i); x < Math.min(nu, i + THIN); x++) sturdy[y * nu + x] = 1;
  }
  const gone = new Uint8Array(nu * ny);
  const parts = (want, then) => {
    const seen = new Uint8Array(nu * ny), stack = [];
    for (let k = 0; k < nu * ny; k++) {
      if (seen[k] || !want(k)) continue;
      const cells = []; seen[k] = 1; stack.push(k);
      let i0 = nu, i1 = 0, j0 = ny, j1 = 0;
      while (stack.length) {
        const c = stack.pop(), i = c % nu, j = (c - i) / nu; cells.push(c);
        i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j);
        for (const n of [i > 0 ? c - 1 : -1, i < nu - 1 ? c + 1 : -1, c - nu, c + nu]) if (n >= 0 && n < nu * ny && !seen[n] && want(n)) { seen[n] = 1; stack.push(n); }
      }
      then(cells, i0, i1, j0, j1);
    }
  };
  // long thin tongues (short teeth of a ragged edge stay)
  parts(k => solid[k] && !sturdy[k], (cells, i0, i1, j0, j1) => { if ((i1 - i0 + 1) * du >= LONG || (j1 - j0 + 1) * dy >= LONG) for (const c of cells) gone[c] = 1; });
  // pieces that touch neither the edges of the wall nor the wall beyond the window
  parts(k => solid[k] && !gone[k], (cells, i0, i1, j0, j1) => { if (i0 > 0 && i1 < nu - 1 && j0 > 0 && j1 < ny - 1) for (const c of cells) gone[c] = 1; });
  // as rectangles: runs along the wall, joined upwards where they repeat
  const live = new Map();
  const close = r => { const e = .012, p0 = r.i0 ? u0 + r.i0 * du - e : u0 - e, p1 = u0 + r.i1 * du + e, q0 = v0 + r.j0 * dy - e, q1 = v0 + r.j1 * dy + e;
    const c = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), L = c(p0, 0, len), R = c(p1, 0, len), B = c(q0, y0, y1), T = c(q1, y0, y1);
    out.push({ kind: 'crumb', through: true, polygon: [[L, B], [R, B], [R, T], [L, T]] }); };
  for (let j = 0; j <= ny; j++) {
    const next = new Map();
    for (let i = 0; j < ny && i < nu; i++) {
      if (!gone[j * nu + i]) continue;
      let k = i; while (k < nu && gone[j * nu + k]) k++;
      const key = i * 4096 + k, r = live.get(key) || { i0: i, i1: k, j0: j, j1: j };
      r.j1 = j + 1; live.delete(key); next.set(key, r); i = k;
    }
    for (const r of live.values()) close(r);
    live.clear(); for (const [k, r] of next) live.set(k, r);
  }
  return out;
}
