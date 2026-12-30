// The towers of the city can be brought down with the bazooka (fiction, of course). Every rocket that strikes one is counted:
// it cracks and sheds dust, and past its measure it breaks where it is weakest and falls (lib/towers-fall.js).
import * as THREE from 'three';
import { towerList, edge } from '../lib/towers-list.js';
import { towerFall } from '../lib/towers-fall.js';
import { crack, bite, unbite, prewarmShatter, BRICKS } from '../lib/towers-fx.js';
import { inPoly } from '../lib/geo.js';
import { invalidateDamageArea } from '../lib/breach-hit.js';
import { destructionOn } from '../lib/damage-switch.js';

const R = Math.random;
export async function add(ctx) {
  const list = towerList(ctx), fall = towerFall(ctx), towers = list.map(def => ({ def, hits: [], damage: 0, cracks: [], bites: [], state: 'standing', next: 0 }));
  prewarmShatter(ctx);
  const inBox = (t, x, z) => x > t.def.box[0] && x < t.def.box[2] && z > t.def.box[1] && z < t.def.box[3];
  const stumpOf = t => fall.done.find(p => p.def === t.def)?.stump;

  // ---- for rockets in flight: the drawn shaft, which leans and narrows where the map only knows an upright footprint.
  // undefined: not ours to say; null: empty air (where the map would still have a wall); else what was struck
  function probe(x, y, z) {
    if (fall.crusher.inNotch(x, y, z)) return null;      // the roof that was there has fallen in
    if (y < 7.5) return undefined;
    for (const t of towers) {
      if (!inBox(t, x, z)) continue; const d = t.def, top = stumpOf(t) ?? d.H;
      // the summit of the Asinelli is open air within its parapet: only that and the little cabin in the middle stand there
      if (d.id === 46965352 && !stumpOf(t) && ctx.asinelli && y > ctx.asinelli.plan.TOP) {
        const A = ctx.asinelli.plan, [lx, lz] = A.lean(y), [u, v] = A.local(x - lx, z - lz), r = Math.max(Math.abs(u), Math.abs(v)), C = A.CELLA;
        const parapet = r >= A.TPARA && r <= A.TOUT && y < A.TOP + 1.02, cabin = u > C[0] && u < C[1] && v > C[2] && v < C[3] && y < A.TOP + 4.6;
        return parapet || cabin ? { kind: 'building', building: d.parts.at(-1) || d.b, owner: d.id, tower: true, x, z } : null;
      }
      if (y < top) { const e = edge(d.ring(y), x, z); if (e.d < .15) return { kind: 'building', building: d.parts.at(-1) || d.b, owner: d.id, tower: true, x, z, nx: e.nx, nz: e.nz }; }
      if (d.parts.some(q => inPoly(x, z, q.p))) return null;
    }
    return undefined;
  }

  // the point of the shaft nearest to a blow at (x, y, z), facing out (or back along the blow, if it came from outside)
  function onFace(d, x, y, z, nx, nz) {
    const e = edge(d.ring(Math.max(0, Math.min(y, d.H))), x, z), l = Math.hypot(e.nx, e.nz) || 1;
    return { d: e.d, x: e.x, y: Math.max(.5, y), z: e.z, nx: e.d > -.3 ? e.nx / l : nx, nz: e.d > -.3 ? e.nz / l : nz };
  }
  // what every blow shows, as on any other wall: a hole where it struck (a black wound where it only came close, or on the
  // open parapet of the Asinelli), the paint gone, dust and bricks
  function marks(t, h) {
    const d = t.def, high = d.id === 46965352 && ctx.asinelli && h.y > ctx.asinelli.plan.TOP - 1.5;
    if (h.d > .7 || high) ctx.fire?.scar?.(h.x + h.nx * .08, h.y, h.z + h.nz * .08, Math.atan2(h.nx, h.nz), 1.8 + R(), 1.6 + R()); else bite(ctx, d, h, t.bites);
    ctx.graffiti?.scrape?.(h.x, h.y, h.z, 1.8);
    puff(h, 9);
  }
  function hit(x, y, z, nx, nz) {
    if (!destructionOn()) return false;
    for (const t of towers) {
      const d = t.def; if (t.state === 'falling' || !inBox(t, x, z) || y > (stumpOf(t) ?? d.H) + 2) continue;
      const h = onFace(d, x, y, z, nx, nz); if (h.d > 2.6) continue;
      if (t.state !== 'standing') { marks(t, h); return false; }      // what is left of a fallen one is wall too
      h.w = h.d > 1.4 ? .5 : 1; t.hits.push(h); t.damage += h.w;
      // what it looks like: the hole, cracks that run from it, a gush of dust, bricks coming away
      t.cracks.push(crack(ctx, d, h)); if (t.damage > d.need * .5) t.cracks.push(crack(ctx, d, { ...h, y: h.y + 3 + R() * 6 }));
      marks(t, h);
      if (t.damage >= d.need) collapse(t);
      return true;
    }
    return false;
  }
  // an explosion close by that is no rocket into it (a car going up, a bottle): soot and dust, nothing counted
  function blast(x, y, z) {
    for (const t of towers) {
      if (t.state === 'falling' || !inBox(t, x, z) || y > (stumpOf(t) ?? t.def.H)) continue;
      const h = onFace(t.def, x, y, z, 0, 1); if (h.d > 4 || h.d < .7) continue;      // (a direct hit is hit()'s)
      h.y = Math.max(1.2, h.y);
      ctx.fire?.scar?.(h.x + h.nx * .08, h.y, h.z + h.nz * .08, Math.atan2(h.nx, h.nz), 3.6 - h.d * .5 + R(), 3 - h.d * .4 + R()); puff(h, 4);
    }
  }
  const clearBites = t => { for (const q of t.bites) unbite(ctx, q); t.bites.length = 0; };
  function puff(h, n) {
    for (let i = 0; i < n; i++) fall.dust.add(h.x + h.nx * .6, h.y + (R() - .5), h.z + h.nz * .6, h.nx * (1 + R() * 3) + (R() - .5) * 2, R() - .3, h.nz * (1 + R() * 3) + (R() - .5) * 2, .8 + R(), 1.2, 2 + R() * 2, .7);
    for (let i = 0; i < 5; i++) fall.chunks.add(h.x + h.nx * .5, h.y + R(), h.z + h.nz * .5, R() * 6.28, .26, .11, .14, 8, BRICKS[R() * BRICKS.length | 0], h.nx * (1 + R() * 4) + (R() - .5) * 2, R() * 2, h.nz * (1 + R() * 4) + (R() - .5) * 2);
  }

  // one who is inside, or right at the foot, gets out in time: thrown clear on the side away from the fall
  function rescue(t, dir) {
    const d = t.def, P = ctx.player, inside = d.id === 46965352 && ctx.asinelli?.state.inside, close = Math.hypot(P.x - d.x, P.z - d.z) < 9;
    if (d.id === 46965352) ctx.asinelli?.ruin?.();
    if (ctx.mode !== 'walk' || ctx.driver?.v || !inside && !close) return;
    const r = 24, [x, z] = ctx.geo.nearestFree(d.x - dir[0] * r, d.z - dir[1] * r, .5);
    if (ctx.driver) ctx.driver.leave?.();
    ctx.placePlayer(x, z, Math.atan2(x - d.x, z - d.z)); ctx.look?.(Math.atan2(x - d.x, z - d.z), .35); ctx.hurt?.hit(.25, -dir[0], -dir[1], .3);
  }
  function collapse(t) {
    if (t.state !== 'standing') return false;
    const f = fall.start(t.def, t.hits.length ? t.hits : [{ y: t.def.min, nx: 0, nz: 1, w: 1 }], t.bites); if (!f) return false;
    t.state = 'falling'; t.fall = f;
    // the soot is a place in the air, not a piece of the wall: it goes before it moves (the holes go with the wall)
    ctx.fire?.unscar?.((x, y, z) => y > 1.5 && inBox(t, x, z) && edge(t.def.ring(Math.min(y, t.def.H)), x, z).d < .4);
    // the unified store must stop colliding with the surfaces of a tower that is falling
    const nb = t.def.box, r = Math.hypot(nb[2] - nb[0], nb[3] - nb[1]) * .5 + 2;
    invalidateDamageArea(ctx, t.def.x, t.def.z, r, 'tower-collapse', { id: t.def.id, box: nb });
    rescue(t, f.dir);
    return true;
  }

  // one falling onto another: the second breaks where it is met and goes the same way; standing it is solid, so the first comes off it
  const at = new THREE.Vector3(), candidates = [], sampleY = [-1, -.5, 0, .5, 1], sampleXZ = [-1, 0, 1];
  function meet(a) {
    const f = a.fall;
    for (const s of f.segments) {
      if (s.gone || !s.group.parent) continue;
      // A sphere enclosing this segment contains all 45 samples, in either of its poses.
      // Reject distant tower boxes once per segment, preserving the existing contact order.
      const p = s.pose, centre = s.group.position;
      const x = p ? p.px : centre.x, y = p ? p.py : centre.y, z = p ? p.pz : centre.z;
      const radius = Math.hypot(s.hx, s.hy, s.hz) + .001;
      candidates.length = 0;
      for (const t of towers) {
        if (t === a || f.met?.has(t) || !(t.state === 'standing' || t.state === 'falling' && t.fall.phase === 'warn')) continue;
        const box = t.def.box;
        if (x + radius < box[0] || x - radius > box[2] || z + radius < box[1] || z - radius > box[3] || y + radius < 2 || y - radius > t.def.H) continue;
        candidates.push(t);
      }
      if (!candidates.length) continue;
      for (const dy of sampleY) for (const dx of sampleXZ) for (const dz of sampleXZ) {
        if (s.pose) { const q = s.pose, r = q.r, x = dx * s.hx, y = dy * s.hy, z = dz * s.hz; at.set(q.px + r[0] * x + r[1] * y + r[2] * z, q.py + r[3] * x + r[4] * y + r[5] * z, q.pz + r[6] * x + r[7] * y + r[8] * z); }
        else at.set(dx * s.hx, dy * s.hy, dz * s.hz).applyQuaternion(s.group.quaternion).add(s.group.position);
        for (const t of candidates) {
          if (!inBox(t, at.x, at.z) || at.y > t.def.H || at.y < 2) continue;
          if (edge(t.def.ring(at.y), at.x, at.z).d > .5) continue;
          (f.met ||= new Set()).add(t);
          if (t.state === 'standing') { t.hits.length = 0; t.hits.push({ x: at.x, y: at.y, z: at.z, nx: f.dir[0], nz: f.dir[1], w: 1 }); t.damage = t.def.need; if (collapse(t)) t.fall.warn = .25; }
          if (t.fall) fall.solid(t.fall, t.def);
          fall.bounce(f, at);
          return;
        }
      }
    }
  }

  // all of them together (a fallen one and its rubble reach across the others), once every damaged one is far behind
  (ctx.menders ||= []).push(far => {
    const hurt = towers.filter(t => t.damage > 0 || t.state !== 'standing');
    if (!hurt.length || !hurt.every(t => t.state !== 'falling' && far(t.def.x, t.def.z))) return;
    fall.mend();
    for (const t of hurt) { clearBites(t); for (const m of t.cracks) { ctx.scene.remove(m); m.geometry.dispose(); } t.cracks.length = 0; t.hits.length = 0; t.damage = 0; t.state = 'standing'; t.fall = null;
      const nb = t.def.box, r = Math.hypot(nb[2] - nb[0], nb[3] - nb[1]) * .5 + 2;
      invalidateDamageArea(ctx, t.def.x, t.def.z, r, 'tower-restore', { id: t.def.id, box: nb });
      if (t.def.id === 46965352) ctx.asinelli?.mend?.(); }
  });

  const update = dt => {
    if (ctx.mode === 'fly') return;
    fall.update(dt);
    for (const t of towers) if (t.state === 'falling' && (t.fall.phase === 'free' || t.fall.phase === 'hinge' && t.fall.theta > .05)) meet(t);
    for (const t of towers) {
      if (t.state === 'falling' && t.fall.phase !== 'warn') { if (t.cracks.length) { for (const m of t.cracks) { ctx.scene.remove(m); m.geometry.dispose(); } t.cracks.length = 0; } if (t.fall.phase === 'done') { t.state = 'down'; if (t.def.id === 46965352) ctx.asinelli?.stand?.(t.fall.plan.stump); } }
      // a badly damaged one keeps trickling dust and bricks
      if (t.state === 'standing' && t.damage >= t.def.need * .6 && (t.next -= dt) < 0) { t.next = .5 + R() * (t.def.need - t.damage > 1.2 ? 2.5 : .8); const h = t.hits[R() * t.hits.length | 0]; if (Math.hypot(h.x - ctx.focus.x, h.z - ctx.focus.z) < 250) puff(h, 2); }
    }
  };
  ctx.towers = { probe, hit, blast, list: towers, fall, collapse: id => { const t = towers.find(q => q.def.id === id); return !!t && collapse(t); } };
  return update;
}
