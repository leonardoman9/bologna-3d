// Làbas, the self-managed social space at Vicolo Bolognetti 2: the courtyard with its arches, tables and market stalls,
// the galleries with the bike workshop, the way in from the alley and the bar. lib/labas-{plan,arch,things,art}.js.
import * as THREE from 'three';
import { addLightRoom } from '../lib/rooms.js';
import { registerVisitable } from '../lib/visitabili.js';
import { sitting } from '../lib/sit.js';
import { builder, counterPanel, loosen } from '../lib/verdi-kit.js';
import { F, W, D, DEPTH, WING, PASS, BAR, BLOCK, RIDGE, siftTile, ceilingAt } from '../lib/labas-plan.js';
import { drawArch, solidArch } from '../lib/labas-arch.js';
import { drawThings, drawHanging, LEVEL } from '../lib/labas-things.js';
import { sheet, R } from '../lib/labas-art.js';

const BARLIST = [['Caffè', 1, 'caffe'], ['Acqua', 1, 'acqua'], ['Spritz', 3.5, 'spritz'], ['Birra artigianale', 4, 'birra'], ['Vino bio', 3, 'vino'], ['Panino', 3.5, 'panino'], ['Piadina', 4, 'piadina'], ['Tagliere', 7, 'tagliere']];
const STALL = [['Panino del forno', 4, 'panino'], ['Tagliere di formaggi', 7, 'tagliere'], ['Vino biologico, un bicchiere', 3, 'vino']];

export async function add(ctx) {
  const { geo } = ctx;
  // ---- the city gives way
  const previous = ctx.sift;
  ctx.sift = (name, d) => { if (previous) d = previous(name, d); if (name.startsWith('t/')) for (const v of Object.values(d)) v.b = v.b.map(siftTile).filter(Boolean); return d; };
  solidArch(geo, F.at);
  const ceiling = geo.ceiling.bind(geo);
  geo.ceiling = (x, z) => ceilingAt(x, z) ?? ceiling(x, z);

  // rain and snow stop at the roofs, and only there: the courtyard stays open to the sky
  const ring = (u0, u1, v0, v1) => [F.at(u0, v0), F.at(u1, v0), F.at(u1, v1), F.at(u0, v1)];
  (ctx.roofs ||= []).push({ h: RIDGE, p: [ring(BLOCK.u0, BLOCK.u1, BLOCK.v0, BLOCK.v1), ring(0, W, 0, D)] });

  const atlas = { texture: sheet(), size: 1024, regions: R };
  const group = () => { const g = new THREE.Group(); g.position.set(F.x, 0, F.z); g.rotation.y = F.yaw; ctx.scene.add(g); return g; };
  const shell = group(), loose = group();
  const b = builder(atlas), lamps = drawArch(b); drawHanging(b); b.finish(shell, LEVEL, null);
  shell.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) m.castShadow = true; });
  const f = builder(atlas), things = drawThings(ctx, f, atlas, loose);
  const painted = new THREE.Group(); loose.add(painted); f.finish(painted, LEVEL, null); loosen(ctx, painted, things.specs);
  // the bar counter is built in: what is loose stops at it
  geo.addWall(F.at(-7.45, 18.9), F.at(-7.45, 22.9)); geo.addWall(F.at(-7.45, 18.9), F.at(BAR.u0, 18.9)); geo.addWall(F.at(-7.45, 22.9), F.at(BAR.u0, 22.9));
  ctx.shadowsDirty = true;

  // ---- light: daylight into the galleries from the courtyard, lamps in the vaults and the bar
  const room = (u0, u1, v0, v1, y1, kind, window, more) => addLightRoom(F.at, u0, u1, v0, v1, -.3, y1, kind, { window, ...more });
  room(-DEPTH.w, W + DEPTH.e, -DEPTH.n, -.35, 5.3, 'glazed', [0, 1]); room(-DEPTH.w, W + DEPTH.e, D + .35, D + DEPTH.s, 5.3, 'glazed', [0, -1]);
  room(-DEPTH.w, -.35, -.35, D + .35, 5.3, 'glazed', [1, 0]); room(W + .35, W + DEPTH.e, -.35, D + .35, 5.3, 'glazed', [-1, 0]);
  room(WING + .2, -DEPTH.w, PASS.v0, PASS.v1, 4.3, 'hall', [-1, 0]);
  room(BAR.u0, BAR.u1, BAR.v0, BAR.v1, BAR.h + .1, 'cosy', [1, 0]);
  const lamp = (u, y, v, o) => { const [x, z] = F.at(u, v); ctx.lights?.add({ x, y, z, color: '#ffc57a', night: true, intensity: 1.1, radius: 8, ...o }); };
  for (const [u, v] of lamps) lamp(u, 3.2, v);
  for (const [u, v] of [[6, 7], [18, 7], [6, 21], [18, 21], [12, 14]]) lamp(u, 5, v, { intensity: .8, radius: 12 });
  lamp((BAR.u0 + BAR.u1) / 2, 2.9, 19, { night: false, intensity: .7, radius: 5 }); lamp(-7, 3.6, 12.6, { radius: 6 });
  for (const v of [1, 19]) lamp(WING - .4, 4.1, v, { radius: 9 });

  // ---- people
  const people = new Map();
  const spot = (u, v, tu, tv, o = {}) => ({ u, v, a: Math.atan2(tu - u, tv - v), ...o });
  const barista = spot(-8.45, 20.8, -6, 20.8);
  const vendors = things.stalls.map((q, i) => spot(q.u + .25, q.v + (i - 1) * .3, 19, q.v));
  const standing = [[18.9, 5.9, 21, 5.6], [18.7, 11.4, 21, 11], [2.2, 10.2, 3, 11], [3, 11, 2.2, 10.2], [8.2, 14.6, 9, 15.4], [9, 15.4, 8.2, 14.6], [-2.6, 25, -4, 25.4], [13.4, 28.4, 13, 27], [-6.4, 21.6, -7.8, 21.4], [-2.2, 6, -2, 7.2], [-2, 7.2, -2.2, 6]].map(q => spot(...q));
  const sitters = things.seats.filter((q, i) => !q.spare && (i * 7) % 11 < 5);
  function make(q, sit) {
    const [x, z] = F.at(q.u ?? q.x, q.v ?? q.z), yaw = F.yaw + q.a + Math.PI;
    const h = ctx.people?.spawn?.({ x, z, yaw, seed: .23 + Math.abs((q.u ?? q.x) * 2.3 + (q.v ?? q.z) * 1.7) % 9, age: 1 }); if (!h) return false;
    h.set(x, z, yaw, sit ? .02 : .04); h.setPose(sit ? 'sit' : 'stand'); people.set(q, h); return true;
  }
  function fill(near) {
    const t = ctx.time ?? 12, k = (ctx.quality ?? 2) < 2 || (ctx.density ?? 2) < 1 ? .5 : 1, busy = (t >= 17 || t < 1 ? 1 : t >= 11 ? .65 : t >= 7.5 ? .35 : .2) * k;
    // by day the courtyard is never deserted; late at night only who looks after it
    const wanted = new Set(near ? [barista, ...vendors.slice(0, t >= 9 && t < 21 ? 3 : 0), ...sitters.slice(0, Math.round(sitters.length * busy)), ...standing.slice(0, Math.round(standing.length * busy))] : []);
    for (const [q, h] of people) if (!h.alive || !wanted.has(q)) { if (h.alive) h.remove(); people.delete(q); }
    let made = 0;
    for (const q of wanted) { if (people.has(q) || made >= 4) continue; const sit = q.h !== undefined; if (sit && ctx.sit?.mine(...F.at(q.x, q.z))) continue; if (!make(q, sit)) break; made++; }
  }

  // ---- ordering: at the bar, at the stalls, and from any seat
  const panel = counterPanel(ctx);
  const shop = (title, items) => panel.open({ title, sub: 'Làbas · Vicolo Bolognetti 2', items, verb: 'Ordina', note: 'Finisce tutto nello zaino (I).', buy: ([n, p, id]) => { const paid = ctx.food?.can(p), answer = ctx.food?.buy(id, p); if (paid) ctx.food.hold(id); return answer || `Ordinato: ${n}`; } });
  const atBar = { label: 'Ordina al bar di Làbas', dist: .5, run: () => shop('Bar di Làbas', BARLIST) }, atStall = { label: 'Compra al banco del mercato', dist: .6, run: () => shop('Mercato contadino', STALL) };
  ctx.actions.push(() => {
    if (ctx.driver || ctx.mode !== 'walk') return null;
    const [u, v] = F.to(ctx.player.x, ctx.player.z);
    if (u > -7.5 && u < -5.9 && v > 18.7 && v < 23.1) return atBar;
    if (u > 19 && u < 20.9 && v > 4 && v < 17.2) return atStall;
    return null;
  });
  { const S = sitting(ctx), [zx, zz] = F.at(W / 2, D / 2), venue = S.venue({ name: 'Làbas', service: 'banco', paper: true, menu: BARLIST, zone: [zx, zz, 24] });
    const all = things.seats.map(q => { const [x, z] = F.at(q.x, q.z), t = q.table && F.at(q.table[0], q.table[1]); return { x, z, h: q.h, yaw: F.yaw + q.a + Math.PI, venue, table: t && { x: t[0], z: t[1], top: q.table[2] } }; });
    S.add((x, z, feet, push) => { if (Math.hypot(x - zx, z - zz) < 30) for (const q of all) push(q); });
    ctx.labas = { name: 'Làbas', at: F.at, to: F.to, seats: all, npcs: people, door: F.at(WING - 1, (PASS.v0 + PASS.v1) / 2), rect: [F.at(BLOCK.u0, BLOCK.v0), F.at(BLOCK.u1, BLOCK.v0), F.at(BLOCK.u1, BLOCK.v1), F.at(BLOCK.u0, BLOCK.v1)] };
  }
  { const [x, z] = ctx.labas.door; registerVisitable(ctx, { name: 'Làbas', x, z, yaw: F.yaw - Math.PI / 2, sub: 'Vicolo Bolognetti 2', poly: ctx.labas.rect, h: 11 }); }

  const [cx, cz] = F.at(W / 2, D / 2); let tick = 1;
  return dt => {
    const c = ctx.camera.position, d = Math.hypot(c.x - cx, c.z - cz);
    // the walls stand in for the map's own, so they are drawn as far as the city's detail is
    shell.visible = d < 700; loose.visible = d < 130;
    if ((tick += dt) > .4) { tick = 0; fill(d < 60); }
  };
}
