// The towers of the city can be brought down with the bazooka (fiction, of course). Every rocket that strikes one is counted:
// it cracks and sheds dust, and past its measure it breaks where it is weakest and falls (lib/towers-fall.js). Places of remembrance are never touched.
import { towerList, edge } from '../lib/towers-list.js';
import { towerFall } from '../lib/towers-fall.js';
import { crack, BRICKS } from '../lib/towers-fx.js';
import { inPoly } from '../lib/geo.js';

const R = Math.random;
export async function add(ctx) {
  const list = towerList(ctx), fall = towerFall(ctx), towers = list.map(def => ({ def, hits: [], damage: 0, cracks: [], state: 'standing', next: 0 }));
  const inBox = (t, x, z) => x > t.def.box[0] && x < t.def.box[2] && z > t.def.box[1] && z < t.def.box[3];
  const stumpOf = t => fall.done.find(p => p.def === t.def)?.stump;

  // ---- for rockets in flight: the drawn shaft, which leans and narrows where the map only knows an upright footprint.
  // undefined: not ours to say; null: empty air (where the map would still have a wall); else what was struck
  function probe(x, y, z) {
    if (fall.crusher.inNotch(x, y, z)) return null;      // the roof that was there has fallen in
    if (y < 7.5) return undefined;
    for (const t of towers) {
      if (!inBox(t, x, z)) continue; const d = t.def, top = stumpOf(t) ?? d.H;
      if (y < top) { const e = edge(d.ring(y), x, z); if (e.d < .15) return { kind: 'building', building: d.parts.at(-1), x, z, nx: e.nx, nz: e.nz }; }
      if (d.parts.some(q => inPoly(x, z, q.p))) return null;
    }
    return undefined;
  }

  function hit(x, y, z, nx, nz) {
    for (const t of towers) {
      const d = t.def; if (t.state !== 'standing' || !inBox(t, x, z) || y > d.H + 2) continue;
      const e = edge(d.ring(Math.max(0, Math.min(y, d.H))), x, z); if (e.d > 2.6) continue;
      const l = Math.hypot(e.nx, e.nz) || 1, h = { x: e.x, y: Math.max(.5, y), z: e.z, nx: e.d > -.3 ? e.nx / l : nx, nz: e.d > -.3 ? e.nz / l : nz };
      h.w = e.d > 1.4 ? .5 : 1; t.hits.push(h); t.damage += h.w;
      // what it looks like: cracks that run from where it struck, a gush of dust, bricks coming away
      t.cracks.push(crack(ctx, d, h)); if (t.damage > d.need * .5) t.cracks.push(crack(ctx, d, { ...h, y: h.y + 3 + R() * 6 }));
      puff(h, 9);
      if (t.damage >= d.need) collapse(t);
      return true;
    }
    return false;
  }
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
    const f = fall.start(t.def, t.hits.length ? t.hits : [{ y: t.def.min, nx: 0, nz: 1, w: 1 }]); if (!f) return false;
    t.state = 'falling'; t.fall = f;
    rescue(t, f.dir);
    return true;
  }

  // all of them together (a fallen one and its rubble reach across the others), once every damaged one is far behind
  (ctx.menders ||= []).push(far => {
    const hurt = towers.filter(t => t.damage > 0 || t.state !== 'standing');
    if (!hurt.length || !hurt.every(t => t.state !== 'falling' && far(t.def.x, t.def.z))) return;
    fall.mend();
    for (const t of hurt) { for (const m of t.cracks) { ctx.scene.remove(m); m.geometry.dispose(); } t.cracks.length = 0; t.hits.length = 0; t.damage = 0; t.state = 'standing'; t.fall = null; if (t.def.id === 46965352) ctx.asinelli?.mend?.(); }
  });

  const update = dt => {
    if (ctx.mode === 'fly') return;
    fall.update(dt);
    for (const t of towers) {
      if (t.state === 'falling' && t.fall.phase !== 'warn') { if (t.cracks.length) { for (const m of t.cracks) { ctx.scene.remove(m); m.geometry.dispose(); } t.cracks.length = 0; } if (t.fall.phase === 'done') { t.state = 'down'; if (t.def.id === 46965352) ctx.asinelli?.stand?.(t.fall.plan.stump); } }
      // a badly damaged one keeps trickling dust and bricks
      if (t.state === 'standing' && t.damage >= t.def.need * .6 && (t.next -= dt) < 0) { t.next = .5 + R() * (t.def.need - t.damage > 1.2 ? 2.5 : .8); const h = t.hits[R() * t.hits.length | 0]; if (Math.hypot(h.x - ctx.focus.x, h.z - ctx.focus.z) < 250) puff(h, 2); }
    }
  };
  ctx.towers = { probe, hit, list: towers, fall, collapse: id => { const t = towers.find(q => q.def.id === id); return !!t && collapse(t); } };
  return update;
}
