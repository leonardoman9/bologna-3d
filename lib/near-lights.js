import * as THREE from 'three';
// The lights that move: headlamps, brake lamps, explosions, fires, sirens. They are painted from above into the same map as
// the street lamps (lib/lights.js), so walls, road, people, puddles and drops see them for nothing: the surfaces do no more
// work than before. (Lights computed pixel by pixel were tried on 31/12: a third to a half of the frames gone.)
// Here is chosen which ones are worth painting, and a headlamp gets a plan of what is in front of it (64 directions, the
// distance of the first wall, post, person or car): the light does not cross houses and people throw long shadows.
// A light is an object of its owner's: h = ctx.near.light({ color, reach, power, kind }); every frame it should shine:
// set h.x, h.y (metres over the local ground), h.z and call ctx.near.show(h, strength). Without show it fades out.
const SLOTS = 32, ROWS = 16, BINS = 64, TAN = .9;
export const plan = new Float32Array(BINS * ROWS), planTex = new THREE.DataTexture(plan, BINS, ROWS, THREE.RedFormat, THREE.FloatType);
planTex.minFilter = planTex.magFilter = THREE.NearestFilter; planTex.generateMipmaps = false;

export const LEVELS = [[0, 0], [8, 0], [16, 2], [28, 6]];      // how many lights, how many of them with shadows
const POINT = 0, BEAM = 1, tint = new THREE.Color();
export function nearLights(ctx) {
  const asked = [], lit = [], movers = [];
  let max = 0, shadows = 0;
  const N = ctx.near = {
    get on() { return max > 0; }, get lit() { return lit; }, stats: { lights: 0, shadows: 0 }, day: false,
    // kind: 'point' (all round) or 'beam' (yaw, wide: half its width in radians). day: seen in daylight too
    light(o) { tint.set(o.color); const h = { x: 0, y: 1, z: 0, yaw: 0, r: tint.r, g: tint.g, b: tint.b, reach: o.reach, power: o.power, wide: o.wide || .6, kind: o.kind === 'beam' ? BEAM : POINT, first: o.first || 0, owner: o.owner || null, k: 0, want: 0, score: 0, ask: false, in: false, keep: false, quick: !!o.quick, day: !!o.day,
      color(c) { tint.set(c); h.r = tint.r; h.g = tint.g; h.b = tint.b; } }; return h; },
    show(h, strength = 1) { if (!max || h.ask || !(strength > .004) || !Number.isFinite(h.x + h.y + h.z)) return; h.ask = true; h.want = strength; asked.push(h); },
    levels(n, s) { max = n; shadows = s; if (!n) { for (const h of lit) { h.in = false; h.k = 0; } lit.length = 0; for (const h of asked) h.ask = false; asked.length = 0; } },
    choose, paint,
  };
  const order = (a, b) => b.score - a.score;
  function choose(dt) {
    N.day = false; if (!max || !asked.length && !lit.length) return;
    const c = ctx.camera.position, e = ctx.camera.matrixWorld.elements, fx = -e[8], fz = -e[10];
    for (let i = 0; i < asked.length; i++) { const h = asked[i], dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz), ahead = (dx * fx + dz * fz) / (d || 1);
      h.score = d > 140 + h.reach ? 0 : (h.first * 1000 + h.power * h.want * h.reach / (12 + d) * (d < h.reach + 6 || ahead > -.1 ? 1 : .15)) * (h.in ? 1.25 : 1); }
    asked.sort(order);
    for (let i = 0; i < lit.length; i++) lit[i].keep = false;
    for (let i = 0; i < asked.length; i++) { const h = asked[i]; h.ask = false; if (i >= max || h.score <= 0) continue;
      if (!h.in) { if (lit.length >= SLOTS) continue; h.in = true; h.k = 0; lit.push(h); } h.keep = true; }
    asked.length = 0;
    // the ones that are not asked for any more fade, and leave their place
    for (let i = lit.length - 1; i >= 0; i--) { const h = lit[i], step = dt / (h.quick ? .03 : .25); h.k += Math.max(-step, Math.min(step, (h.keep ? 1 : 0) - h.k)); if (h.day && h.k > 0) N.day = true; if (h.k <= 0 && !h.keep) { h.in = false; lit[i] = lit[lit.length - 1]; lit.pop(); } }
    lit.sort(order);
  }
  // into the batch of moving lights of layers/effects.js. `night`: 0 by day, when only what outshines the sun is painted
  function paint(to, night) {
    let rows = 0;
    for (let n = 0; n < lit.length; n++) { const h = lit[n]; if (!night && !h.day || h.y < -1.5) continue;
      // in a foggy night the air takes half of what the others' headlamps would lay on the road
      const s = h.power * h.want * h.k * (h.kind && !h.first ? 1 - .6 * (ctx.mistNight || 0) : 1); let row = -1; if (h.kind && rows < shadows && rows < ROWS) shade(h, row = rows++, -Math.sin(h.yaw), -Math.cos(h.yaw));
      to.push(h.x, h.y, h.z, h.reach, h.r * s, h.g * s, h.b * s, h.kind ? Math.cos(h.wide) : 0, -Math.sin(h.yaw), -Math.cos(h.yaw), row); }
    N.stats.lights = lit.length; N.stats.shadows = rows; if (rows) planTex.needsUpdate = true;
  }
  // The plan of what stands in front of a lamp, in directions evenly spread across its view
  let base = 0, ox = 0, oz = 0, ux = 0, uz = 0, vx = 0, vz = 0;
  const cut = (ax, az, bx, bz, far) => {
    let a = (ax - ox) * ux + (az - oz) * uz, b = (bx - ox) * ux + (bz - oz) * uz, s = (ax - ox) * vx + (az - oz) * vz, t = (bx - ox) * vx + (bz - oz) * vz;
    if (a < .08 && b < .08) return; if (a < .08) { s += (t - s) * (.08 - a) / (b - a); a = .08; } else if (b < .08) { t += (s - t) * (.08 - b) / (a - b); b = .08; }
    let k0 = s / a, k1 = t / b; if (k0 > k1) { let q = k0; k0 = k1; k1 = q; q = a; a = b; b = q; q = s; s = t; t = q; }
    const i0 = Math.max(0, Math.ceil((k0 / TAN * .5 + .5) * (BINS - 1))), i1 = Math.min(BINS - 1, Math.floor((k1 / TAN * .5 + .5) * (BINS - 1)));
    for (let i = i0; i <= i1; i++) { const k = (i / (BINS - 1) * 2 - 1) * TAN, den = (t - s) - k * (b - a), q = Math.abs(den) < 1e-6 ? 0 : (k * a - s) / den, f = a + (b - a) * Math.max(0, Math.min(1, q)), r = f * Math.sqrt(1 + k * k) + far; if (r < plan[base + i]) plan[base + i] = r; }
  };
  function shade(h, row, dx, dz) {
    base = row * BINS; ox = h.x; oz = h.z; ux = dx; uz = dz; vx = -dz; vz = dx; for (let i = 0; i < BINS; i++) plan[base + i] = 1e4;
    const R = h.reach, geo = ctx.geo, y = h.y, mx = ox + ux * R / 2, mz = oz + uz * R / 2, walls = geo.walls._near(mx, mz, R / 2);
    for (let i = 0; i < walls.length; i++) { const w = walls[i]; if (w.off || w.kind === 1 || y < (w.y0 ?? -1.5) || y > (w.y1 ?? 1e9)) continue; cut(w.a[0], w.a[1], w.b[0], w.b[1], 0); }
    if (y < -1.5) return;
    const posts = geo.posts._near(mx, mz, R / 2);
    for (let i = 0; i < posts.length; i++) { const p = posts[i]; if (p.off || p.r <= 0 || p.r > 1.2) continue; const x = p.x - ox, z = p.z - oz, d = Math.hypot(x, z); if (d < .4 || d > R) continue; const r = Math.min(p.r, .3) / d; cut(p.x + z * r, p.z - x * r, p.x - z * r, p.z + x * r, p.r); }
    const list = ctx.movers?.near(mx, mz, R / 2 + 3, movers); if (!list) return;
    for (let i = 0; i < list.length; i++) { const m = list[i]; if (m.ref === h.owner || m.ref === 'player' && h.first || m.ref?.deep) continue; const x = m.x - ox, z = m.z - oz, d = Math.hypot(x, z); if (d < .5) continue;
      if (m.kind === 'ped') { const r = .24 / d; cut(m.x + z * r, m.z - x * r, m.x - z * r, m.z + x * r, .3); continue; }
      const s = Math.sin(m.yaw), c = Math.cos(m.yaw), lx = x * c - z * s, lz = x * s + z * c, hw = m.hw * .92, hl = m.hl * .95, sx = lx > 0 ? hw : -hw, sz = lz > 0 ? hl : -hl;      // its two far sides: a car's own near side stays lit
      cut(m.x + c * sx - s * hl, m.z - s * sx - c * hl, m.x + c * sx + s * hl, m.z - s * sx + c * hl, .1); cut(m.x - c * hw + s * sz, m.z + s * hw + c * sz, m.x + c * hw + s * sz, m.z - s * hw + c * sz, .1); }
  }
  const sync = () => { const l = LEVELS[ctx.gfx?.values?.lights ?? 3] || LEVELS[3]; N.levels(l[0], l[1]); };
  if (ctx.gfx?.subscribe) ctx.gfx.subscribe(sync); sync();
  return N;
}
