// A walk-in place behind a wall of the map (study rooms, bars, restaurants): the hole in the facade, the doors, the city
// walls it swallows, the floor, loose tables and chairs with seats one can take, people, counter and map entry. A place
// layer only says where it is and draws what is its own. Built on lib/verdi-kit.js.
// Local frame: origin on the wall of the map, +x to the right seen from the street, +z out of the wall; y is measured from
// the floor of the ground floor, and an upper floor is just a height (stairs are declared to geo.floor).
import * as THREE from 'three';
import { addRoom, updateRooms } from './openings.js';
import { addLightRoom } from './rooms.js';
import { registerVisitable } from './visitabili.js';
import { sitting } from './sit.js';
import { paint, builder, loosen, solid, crowd, counterPanel } from './verdi-kit.js';
import { portalBoxAt, portalVisible, breachNearRoom } from './occlusion.js';

export { frameAt } from './verdi-kit.js';

const METAL = '#2a2b2e';

// One sheet of signs and pictures: { name: [w, h, background, draw(g, w, h, text)] }, packed row by row
export function sheet(entries, size = 1536) {
  const regions = {}; let x = 0, y = 0, row = 0;
  for (const [name, [w, h]] of Object.entries(entries)) {
    if (x + w > size) { x = 0; y += row + 2; row = 0; }
    regions[name] = [x, y, w, h]; x += w + 2; row = Math.max(row, h);
  }
  if (y + row > size) console.warn('luoghi: sheet too small', y + row);
  const texture = paint(size, size, g => {
    for (const [name, [w, h, bg, draw]] of Object.entries(entries)) {
      const [px, py] = regions[name]; g.save(); g.translate(px, py); g.beginPath(); g.rect(0, 0, w, h); g.clip();
      if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const text = (s, tx, ty, px_, color, font = 'Helvetica,Arial,sans-serif', weight = 700, max = w - 12) => { g.font = `${weight} ${px_}px ${font}`; g.fillStyle = color; g.fillText(s, tx, ty, max); };
      draw?.(g, w, h, text); g.restore();
    }
  });
  return { texture, size, regions };
}

// spec: { id, F, name, sub, cat ('studio' | 'locali'), x0, x1, zb (back wall, negative), z0 (inner face of the front wall),
//   H (ceiling), top (how high the wall is opened), doors: [{ x, w, h }], windows: [[x0, x1, y0, y1]], open(hours),
//   light: 'shop' | 'cosy' | 'hall', lamp, atlas, levels: [{ x0, x1, z0, z1, y(x, z) }] (raised floors inside),
//   walls: wall colour, floor: floor colour(s), ceiling: colour or null }
export function venue(ctx, spec) {
  const { geo } = ctx;
  const { F, x0, x1, zb, z0 = -.3, H = 3.4, doors, windows = [], levels = [], atlas } = spec;
  const H0 = (x, z) => geo.height?.(x, z) ?? 0, ground = (lx, lz) => H0(...F.at(lx, lz));
  let base = -Infinity;
  for (const [x, z] of spec.alsoGround ?? []) base = Math.max(base, ground(x, z));      // yards and passages behind the room
  for (let i = 0; i <= 8; i++) for (let j = 0; j <= 4; j++) base = Math.max(base, ground(x0 + (x1 - x0) * i / 8, zb * j / 4));
  const street = ground(doors[0].x, .3), top = spec.top ?? H + .1, cx = (x0 + x1) / 2, mid = (zb + z0) / 2;
  // Portals: from the street the room is only seen through its doors, windows and back passages; elsewhere the wall
  // already hides it, so it need not be drawn (lib/occlusion.js). Boxes built once, in real elevations.
  const portals = [];
  const portal = (a, c, lo, hi, z) => portals.push(portalBoxAt(F.at, a, c, base + lo, base + hi, z - .35, z + .45, .55));
  for (const d of doors) portal(d.x - d.w / 2, d.x + d.w / 2, Math.min(0, street - base) - .5, d.h + .35, z0);
  for (const [a, c, lo, hi] of windows) portal(a, c, lo, hi, z0);
  for (const [a, c, lo, hi] of spec.back ?? []) portal(a, c, lo, hi, zb);

  const root = new THREE.Group(); root.position.set(F.x, 0, F.z); root.rotation.y = F.yaw; ctx.scene.add(root);
  const room = new THREE.Group(), out = new THREE.Group(), leavesOpen = new THREE.Group(), leavesShut = new THREE.Group(); root.add(room, out, leavesOpen, leavesShut);
  room.visible = false; leavesOpen.visible = leavesShut.visible = false;
  const b = builder(atlas), room_b = b, o = builder(atlas), specs = [], outSpecs = [], people = [], seats = [], lamp = { value: spec.lamp ?? .42 };
  const outLevel = spec.outLevel ?? base;                // what stands outside (terraces) and the front are drawn here

  const wall = (ax, az, bx, bz) => geo.addWall(F.at(ax, az), F.at(bx, bz));
  const inRoom = (lx, lz) => lx > x0 - .05 && lx < x1 + .05 && lz < z0 + .05 && lz > zb - .05;
  const inDoor = (lx, lz) => lz >= z0 - .05 && lz < .35 && doors.some(d => Math.abs(lx - d.x) < d.w / 2);
  geo.walkIn.push((x, z) => { const [lx, lz] = F.to(x, z); return inRoom(lx, lz) || inDoor(lx, lz); });

  // the floor feet and wheels stand on: level with the highest ground of the plan, plus the raised parts
  const dirX = F.at(1, 0);
  geo.addFloor?.([F.x, F.z], dirX, x0, x1, zb, z0 + .001, (w, u) => {
    let h = base - ground(u, w); for (const l of levels) if (u >= l.x0 && u <= l.x1 && w >= l.z0 && w <= l.z1) h = Math.max(h, base + l.y(u, w) - ground(u, w)); return h > .02 ? h : 0;
  });
  for (const d of doors) geo.addFloor?.([F.x, F.z], dirX, d.x - d.w / 2, d.x + d.w / 2, z0, .35, (w, u) => { const t = Math.min(1, Math.max(0, (.35 - w) / .5)), h = (base - ground(u, w)) * t; return h > .02 ? h : 0; });

  // ---------------------------------------------------------------- holes in the wall
  const holes = [...doors.map(d => [d.x - d.w / 2 - cx, d.x + d.w / 2 - cx, -.4 + (street - base), d.h]), ...windows.map(([a, c, lo, hi]) => [a - cx, c - cx, lo, hi])];
  const at = F.at(cx, 0), frame = { x: at[0], z: at[1], yaw: F.yaw, out: 1, W: x1 - x0, D: -zb, far: 80 };
  let near = false;
  addRoom({ ...frame, base, w0: z0 - .1, w1: .6, holes, set(q) { near = q; } });
  addRoom({ ...frame, base, w0: zb - .1, w1: z0 - .02, holes: [[x0 - cx, x1 - cx, -.3, top]], set() {} });

  // ---------------------------------------------------------------- shell
  const wallColour = spec.walls ?? '#ece8df', floors = [].concat(spec.floor ?? '#9a9893');
  const reveal = spec.reveal ?? '#c9bca4';
  { const step = spec.tile ?? .8; let n = 7;
    for (let x = x0; x < x1 - .01; x += step) for (let z = z0; z > zb + .01; z -= step) { n = (n * 29 + 11) % 97; const w = Math.min(step, x1 - x), d = Math.min(step, z - zb); b.box(w - .012, .03, d - .012, x + w / 2, -.01, z - d / 2, floors[n % floors.length]); }
    b.box(x1 - x0, .02, z0 - zb, cx, -.03, mid, '#55524d');
    for (const d of doors) b.box(d.w, .04, -z0 + .12, d.x, -.01, z0 / 2 + .04, '#8f887a'); }
  // a raised floor that can be walked on is drawn here too, so that it can never be there for the feet only (stairs and
  // ramps, whose height changes, are drawn step by step by the place itself)
  for (const l of levels) { const y = l.y(l.x0, l.z0); if (Math.abs(l.y(l.x1, l.z1) - y) > .01) continue;
    const step = spec.tile ?? .8; let n = 3;
    for (let x = l.x0; x < l.x1 - .01; x += step) for (let z = l.z1; z > l.z0 + .01; z -= step) { n = (n * 29 + 11) % 97; const w = Math.min(step, l.x1 - x), d = Math.min(step, z - l.z0); b.box(w - .012, .03, d - .012, x + w / 2, y - .015, z - d / 2, floors[n % floors.length]); }
    b.box(l.x1 - l.x0, .2, l.z1 - l.z0, (l.x0 + l.x1) / 2, y - .13, (l.z0 + l.z1) / 2, '#d9ccb2');      // the slab, its underside seen from below
  }
  for (const [x, s] of [[x0, -1], [x1, 1]]) b.box(.1, top, z0 - zb, x + s * .05, top / 2, mid, wallColour);
  { const back = spec.back ?? [], xs = [...new Set([x0 - .1, x1 + .1, ...back.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);      // the back wall, around any doors through it
    for (let i = 1; i < xs.length; i++) { const a = xs[i - 1], c = xs[i]; let y = 0; for (const q of back.filter(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2).sort((p, q) => p[2] - q[2])) { if (q[2] > y + .01) b.box(c - a, q[2] - y, .1, (a + c) / 2, (y + q[2]) / 2, zb - .05, wallColour); y = Math.max(y, q[3]); } if (top > y + .01) b.box(c - a, top - y, .1, (a + c) / 2, (y + top) / 2, zb - .05, wallColour); } }
  // the front wall from inside, around its openings
  { const cuts = [...doors.map(d => [d.x - d.w / 2, d.x + d.w / 2, 0, d.h]), ...windows].sort((p, q) => p[0] - q[0]);
    const xs = [...new Set([x0, x1, ...cuts.flatMap(c => [c[0], c[1]])])].sort((p, q) => p - q);
    for (let i = 1; i < xs.length; i++) {
      const a = xs[i - 1], c = xs[i]; if (c - a < .01) continue; let y = 0;
      for (const q of cuts.filter(q => q[0] < (a + c) / 2 && q[1] > (a + c) / 2).sort((p, q) => p[2] - q[2])) { if (q[2] > y + .01) b.box(c - a, q[2] - y, .08, (a + c) / 2, (y + q[2]) / 2, z0 + .02, wallColour); y = Math.max(y, q[3]); }
      if (top > y + .01) b.box(c - a, top - y, .08, (a + c) / 2, (y + top) / 2, z0 + .02, wallColour);
    } }
  if (spec.ceiling !== null) b.box(x1 - x0, .08, z0 - zb, cx, H + .04, mid, spec.ceiling ?? '#e9e7e1');
  // window panes, sills and reveals
  for (const [a, c, lo, hi] of windows) {
    b.glass(c - a, hi - lo, .012, (a + c) / 2, (lo + hi) / 2, -.06);
    for (const x of [a, c]) b.box(.06, hi - lo, -z0 + .06, x, (lo + hi) / 2, z0 / 2, reveal);
    b.box(c - a, .06, -z0 + .12, (a + c) / 2, lo - .03, z0 / 2 + .02, reveal); b.box(c - a, .06, -z0 + .06, (a + c) / 2, hi + .02, z0 / 2, reveal);
  }
  for (const d of doors) {
    const half = d.w / 2, lw = half - .02, frameC = spec.doorColour ?? '#3a3d40';
    for (const s of [-1, 1]) b.box(.06, d.h, -z0 + .04, d.x + s * (half + .03), d.h / 2, z0 / 2, reveal);
    b.box(d.w + .12, .06, -z0 + .04, d.x, d.h + .03, z0 / 2, reveal);
    // two glazed leaves: folded back inside when open, in the wall when shut
    for (const s of [-1, 1]) {
      const leaf = (group, x, z, turn) => {
        const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = turn; group.add(g);
        const k = builder(atlas);
        for (const e of [-1, 1]) k.box(.05, d.h - .06, .045, e * (lw / 2 - .025), d.h / 2, 0, frameC);
        for (const y of [.09, 1.0, d.h - .08]) k.box(lw - .1, y < .2 ? .16 : .07, .045, 0, y, 0, frameC);
        k.glass(lw - .1, d.h - .2, .012, 0, d.h / 2, 0); k.box(.03, .3, .05, -s * (lw / 2 - .12), 1.05, .045, '#c9ccd0');
        k.finish(g, base, null);
      };
      leaf(leavesOpen, d.x + s * (half - .03), z0 - lw / 2, Math.PI / 2);
      leaf(leavesShut, d.x + s * half / 2, -.1, 0);
    }
  }

  // ---------------------------------------------------------------- walls that stop
  wall(x0, z0, x0, zb); wall(x1, zb, x1, z0);
  { let u = x0; for (const q of [...spec.back ?? []].sort((p, r) => p[0] - r[0])) { wall(u, zb, q[0], zb); u = q[1]; } wall(u, zb, x1, zb); }
  { let u = x0; for (const d of [...doors].sort((p, q) => p.x - q.x)) { wall(u, z0, d.x - d.w / 2, z0); for (const s of [-1, 1]) wall(d.x + s * d.w / 2, z0, d.x + s * d.w / 2, 0); u = d.x + d.w / 2; } wall(u, z0, x1, z0); }
  const shutWalls = doors.map(d => wall(d.x - d.w / 2, -.1, d.x + d.w / 2, -.1));

  addLightRoom(F.at, x0, x1, zb, z0 + .1, -.3, top, spec.light ?? 'shop', { window: [0, 1], ...spec.lightMore });

  // ---------------------------------------------------------------- furniture
  const S = sitting(ctx);
  // a loose thing: half sizes of its plan and its height, all in the room's frame; draw it first, inside these bounds
  const prop = (x, z, hx, hz, y0, y1, mass, turn = 0, extra, outside = false) => { const s = { at: [x, z], half: [hx, hz], y: [y0, y1], mass, yaw: turn, ...extra }; (outside ? outSpecs : specs).push(s); return s; };

  // what stands outside rests on the street under its own spot, not on the room's floor: the pavement runs downhill from
  // there. lie: how far that spot is above (below, if negative) the level the front is drawn at
  const lie = (x, z) => { const [wx, wz] = F.at(x, z); return H0(wx, wz) + (geo.floor?.(wx, wz) || 0) - outLevel; };

  // a chair; a: the way whoever sits looks (0 towards the street, as (sin a, cos a))
  function chair(x, z, a, { y = 0, colour = '#2c2d31', legs = METAL, seatVenue = null, table = null, person = null, stool = false, h = .46, outside = false } = {}) {
    const b = outside ? o : room_b;
    if (outside) y += lie(x, z);
    b.at(x, z, a, () => {
      const seat = stool ? .72 : h;
      if (stool) { b.cyl(.17, .17, .05, 0, seat - .025, 0, colour, 14); for (const [dx, dz] of [[-.11, -.11], [.11, -.11], [-.11, .11], [.11, .11]]) b.box(.028, seat - .06, .028, dx, (seat - .06) / 2 + .012, dz, legs); b.box(.25, .02, .02, 0, .28, .11, legs); }
      else { b.box(.42, .045, .42, 0, seat - .022, 0, colour); b.box(.38, .24, .03, 0, seat + .33, -.19, colour, 0, 0, -.08);
        for (const dx of [-.17, .17]) { b.box(.03, seat - .05, .03, dx, (seat - .05) / 2 + .012, .17, legs); b.box(.03, seat - .05, .03, dx, (seat - .05) / 2 + .012, -.17, legs); b.box(.03, .3, .025, dx, seat + .14, -.19, legs); } }
    }, y);
    const spec_ = prop(x, z, stool ? .2 : .235, stool ? .2 : .235, y + .008, y + (stool ? .75 : 1.0), stool ? 3 : 4.5, a, undefined, outside);
    if (seatVenue) {
      const [wx, wz] = F.at(x, z), t = table && F.at(table.x, table.z);
      seats.push({ x: wx, z: wz, floor: (outside ? outLevel : base) + y, h: stool ? .72 : h + .01, yaw: F.yaw + a + Math.PI, venue: seatVenue, table: t && { x: t[0], z: t[1], top: table.top ?? .75 } });
    }
    if (person !== null) people.push({ x, z, a, sit: true, out: true, role: person });
    return spec_;
  }

  // a table w wide (x) and d deep (z) before turning
  function table(x, z, w, d, { y = 0, h = .75, colour = '#e8e6e1', legs = METAL, turn = 0, mass, round = false, pedestal = false, outside = false } = {}) {
    const b = outside ? o : room_b;
    if (outside) y += lie(x, z);
    b.at(x, z, turn, () => {
      if (round) b.cyl(w / 2, w / 2, .035, 0, h - .018, 0, colour, 20); else b.box(w, .04, d, 0, h - .02, 0, colour);
      if (pedestal || round) { b.cyl(.035, .035, h - .06, 0, (h - .06) / 2 + .012, 0, legs, 8); b.cyl(Math.min(w, d) * .3, Math.min(w, d) * .32, .025, 0, .025, 0, legs, 12); }
      else { for (const a of [-1, 1]) for (const c of [-1, 1]) b.box(.05, h - .05, .05, a * (w / 2 - .09), (h - .05) / 2 + .012, c * (d / 2 - .09), legs); b.box(w - .24, .05, .04, 0, h - .1, 0, legs); }
    }, y);
    return prop(x, z, w / 2 + .005, d / 2 + .005, y + .008, y + h + .005, mass ?? Math.min(45, 6 + w * d * 14), turn, undefined, outside);
  }

  // a fixed counter or piece built into the room: walls around it, loose things stop against it
  function block(x, z, w, d, h, { y = 0, walls = true } = {}) {
    solid(ctx, F, x, y + h / 2, z, w / 2, h / 2, d / 2, base);
    if (walls) { const c = [[x - w / 2, z - d / 2], [x + w / 2, z - d / 2], [x + w / 2, z + d / 2], [x - w / 2, z + d / 2]]; for (let i = 0; i < 4; i++) wall(...c[i], ...c[(i + 1) % 4]); }
  }

  const person = (x, z, a, { sit = false, role = 'guest', y = 0, char = null } = {}) => { const s = { x, z, a, sit, role, out: true, y, char }; people.push(s); return s; };

  // ---------------------------------------------------------------- ordering at a counter
  const counters = [];
  const service = (x, z, { r = 1.3, title, sub, menu }) => counters.push({ x, z, r, title: title ?? spec.name, sub: sub ?? spec.sub, menu });

  // ================================================================ once the place is drawn
  function done() {
    b.finish(room, base, lamp);
    o.finish(out, outLevel, null);
    loosen(ctx, room, specs);
    if (outSpecs.length) loosen(ctx, out, outSpecs);
    S.add((x, z, feet, push) => { if (Math.abs(x - at[0]) + Math.abs(z - at[1]) < 45) for (const s of seats) push(s); });

    const [dx, dz] = F.at(doors[0].x, .9), poly = [F.at(x0, zb), F.at(x1, zb), F.at(x1, 0), F.at(x0, 0)];
    registerVisitable(ctx, { name: spec.name, x: dx, z: dz, yaw: F.yaw, sub: spec.sub, poly, h: 0 });
    ((ctx.luoghi ||= {})[spec.cat] ||= []).push({ name: spec.name, x: dx, z: dz, yaw: F.yaw, sub: spec.sub });
    ctx.poi?.refresh?.();
    const [lx, lz] = F.at(doors[0].x, .7);
    ctx.lights?.add?.({ x: lx, y: 2.7 + base - H0(lx, lz), z: lz, color: '#ffdcaa', intensity: 1.2, radius: 8, night: true });

    const panel = counterPanel(ctx), crew = crowd(ctx, F, base);
    const open = items => panel.open({ title: items.title, sub: items.sub, items: items.menu.map(([n, p, id]) => [n, p, id]), verb: 'Ordina', note: 'B per mangiare o bere, X per metterlo via.', buy: ([, price, id]) => {
      if (!ctx.food) return 'La cassa non va.'; const paid = ctx.food.can(price), msg = ctx.food.buy(id, price); if (!paid || !ctx.food.hold(id)) return msg; ctx.audio?.play?.('door', .15); return `${ctx.food.FOOD[id].name}: ecco a te.`; } });
    const act = { label: '', dist: 0, run: () => {} };
    let carved = false, isOpen = null, tick = 1;
    const vis = { shown: true, hold: 0 }, fc = Math.cos(F.yaw), fs = Math.sin(F.yaw);
    // a shut door whose glass has been punched out is a way in; nobody is there to serve all the same
    const smashed = new Set(), leaves = (i, on) => { for (const k of [2 * i, 2 * i + 1]) leavesShut.children[k].visible = on; };
    ctx.bus?.on('glass', e => { const [px, pz] = F.to(e.x, e.z); if (isOpen || Math.abs(pz) > .45) return;
      doors.forEach((d, i) => { if (Math.abs(px - d.x) < d.w / 2 + .05 && e.y < d.h + .2) { smashed.add(i); leaves(i, false); shutWalls[i].off = true; } }); });
    // a window punched out is an opening to vault through (lib/parkour.js), both ways
    const gaps = new Map(), openings = ctx.openings ||= new Set();
    ctx.bus?.on('glass', e => { const [px, pz] = F.to(e.x, e.z); if (Math.abs(pz) > .45) return;
      windows.forEach(([a, c, lo, hi], i) => { if (gaps.has(i) || px < a - .1 || px > c + .1 || e.y < lo - .3 || e.y > hi + .3) return;
        const gap = { F, a, c, lo, hi, z0 }; gaps.set(i, gap); openings.add(gap); }); });
    const repair = () => { for (const i of smashed) { leaves(i, true); shutWalls[i].off = !!isOpen; } smashed.clear(); };
    (ctx.menders ||= []).push(far => { if (gaps.size && far(...F.at(doors[0].x, 0))) { for (const g of gaps.values()) openings.delete(g); gaps.clear(); } });
    (ctx.menders ||= []).push(far => { if (smashed.size && far(...F.at(doors[0].x, 0))) repair(); });

    ctx.actions.push(() => {
      if (ctx.driver || ctx.mode !== 'walk' || !isOpen) return null;
      const P = ctx.player, [px, pz] = F.to(P.x, P.z); if (!inRoom(px, pz) && !inDoor(px, pz)) return null;
      for (const c of counters) { const d = Math.hypot(px - c.x, pz - c.z); if (d > c.r) continue; act.label = `Ordina · ${c.title}`; act.dist = d * .4; act.run = () => open(c); return act; }
      return null;
    });

    // the walls of the map that run through the room go; the facade keeps only the doorways
    function carve() {
      const R = Math.hypot(x1 - x0, zb) / 2 + 8, list = [...geo.walls.near(...F.at(cx, mid), R)].filter(w => w.building && !w.off);
      if (!list.length) return false;
      let facade = false;
      for (const w of list) {
        const a = F.to(...w.a), c = F.to(...w.b);
        if (Math.abs(a[1]) < .3 && Math.abs(c[1]) < .3) {
          const lo = Math.min(a[0], c[0]), hi = Math.max(a[0], c[0]); if (hi > x0 && lo < x1) facade = true;
          const cut = doors.map(d => [d.x - d.w / 2, d.x + d.w / 2]).filter(([p, q]) => q > lo && p < hi).sort((p, q) => p[0] - q[0]);
          if (!cut.length) continue;
          w.off = true; let u = lo;
          for (const [p, q] of cut) { if (p > u + .02) geo.addWall(F.at(u, a[1]), F.at(p, a[1]), w.kind, w.building); u = q; }
          if (hi > u + .02) geo.addWall(F.at(u, a[1]), F.at(hi, a[1]), w.kind, w.building);
          continue;
        }
        for (let k = 0; k <= 60; k++) { const x = a[0] + (c[0] - a[0]) * k / 60, z = a[1] + (c[1] - a[1]) * k / 60; if (inRoom(x, z) || inDoor(x, z)) { w.off = true; break; } }
      }
      return facade;
    }

    let shown = false;
    const breachRadius = Math.hypot((x1 - x0) / 2, Math.abs(zb)) + 2;
    let spawnInside = true;
    const maySpawn = s => spawnInside || !inRoom(s.x, s.z);
    // the door leaves live inside the room: when the room is hidden (its wall not cut open, lib/openings.js) the city
    // wall already covers them, and drawing them was wasted work
    const dress = () => { leavesOpen.visible = shown && isOpen === true; leavesShut.visible = shown && isOpen === false; };
    const api = {
      name: spec.name, F, base, rect: poly, door: [dx, dz], at: F.at, to: F.to, seats, npcs: crew.people, people, specs, get open() { return isOpen; }, openCounter: i => counters[i] && open(counters[i]),
      update(dt) {
        const c = ctx.camera.position, d = Math.hypot(c.x - at[0], c.z - at[1]);
        root.visible = d < 260;
        if (!ctx.tobacco?.shops.length) updateRooms(c, dt);
        const lx = (c.x - F.x) * fc - (c.z - F.z) * fs, lz = (c.x - F.x) * fs + (c.z - F.z) * fc;
        const also = !!spec.also?.(lx, lz);                         // the yard behind looks in too
        let show = false;
        const inside = also || lx > x0 - .8 && lx < x1 + .8 && lz < z0 + .8 && lz > zb - .8;
        const breached = d < 260 && breachNearRoom(at[0], at[1], breachRadius);
        if (near || inside || breached) {
          show = portalVisible(ctx, vis, portals, inside || breached, dt, .25);
        } else { vis.shown = false; vis.hold = 0; }
        if (show !== shown) { shown = show; room.visible = show; }
        dress();
        if ((tick += dt) < .4) return; tick = 0;
        const [px, pz] = F.to(ctx.player.x, ctx.player.z), h = (((ctx.time ?? 12) % 24) + 24) % 24;
        const now = !spec.open || spec.open(h) || !smashed.size && !gaps.size && inRoom(px, pz) && pz < -.2;      // nobody gets locked in (who broke in has the way out)
        if (now !== isOpen) { isOpen = now; if (now) repair(); dress(); for (const w of shutWalls) w.off = now; if (!now && panel.title && counters.some(q => q.title === panel.title)) panel.close(); }
        if (!carved && d < 220) carved = carve();
        lamp.value = (spec.lamp ?? .42) + (ctx.uniforms?.uNight.value || 0) * .12;
        const wanted = d < 45 && now ? people.filter((s, i) => s.char || (ctx.quality ?? 2) > 1 || i % 2 === 0).filter(s => !ctx.sit?.mine(...F.at(s.x, s.z), .6)) : [];
        // Preserve people already present and named characters, and allow physical interactions near the player.
        spawnInside = show || Math.hypot(ctx.player.x - at[0], ctx.player.z - at[1]) < breachRadius + 10;
        crew.fill(wanted, maySpawn);
      },
    };
    return api;
  }

  return { b, o, out, room, base, street, F, top, H, lamp, specs, seats, lie, wall, block, prop, chair, table, person, service, done, levels };
}

// the parts of a study room or an eatery that keep coming back
export function ceilingPanels(v, x0, x1, z0, z1, gapX = 2.4, gapZ = 2.4, y = v.H) {
  for (let x = x0 + gapX / 2; x < x1; x += gapX) for (let z = z1 + gapZ / 2; z < z0; z += gapZ) { v.b.box(.64, .03, .64, x, y - .012, z, '#b9bcbe'); v.b.glow(.56, .012, .56, x, y - .032, z, '#fff6e2'); }
}
// a bookcase along a wall, fixed: a: the way its books face
export function bookcase(v, x, z, a, w, h = 2.2, { colour = '#6b4a30', y = 0 } = {}) {
  const inks = ['#7a2a24', '#23405e', '#3d5a3a', '#b08a3e', '#5a3a5c', '#8a8478', '#2b2b2e', '#c9bda0'];
  v.b.at(x, z, a, () => {
    v.b.box(w, h, .03, 0, h / 2, -.14, colour); for (const s of [-1, 1]) v.b.box(.035, h, .32, s * (w / 2 - .018), h / 2, 0, colour);
    let n = Math.abs(Math.round(x * 7 + z * 13)) + 3;
    for (let sy = .08; sy < h - .1; sy += .38) {
      v.b.box(w - .06, .03, .3, 0, sy, 0, colour);
      if (sy > h - .4) break;
      for (let bx = -w / 2 + .07; bx < w / 2 - .09;) { n = (n * 37 + 17) % 101; const bw = .03 + n % 4 * .012, bh = .2 + n % 7 * .016; if (n % 13) v.b.box(bw, bh, .2, bx + bw / 2, sy + .015 + bh / 2, .01, inks[n % inks.length]); bx += bw + .004; }
    }
    v.b.box(w, .04, .33, 0, h, 0, colour);
  }, y);
  // turned to the nearest quarter for the block that loose things stop at
  const along = Math.abs(Math.sin(a)) > .7;
  v.block(x, z, along ? .32 : w, along ? w : .32, h, { y });
}
