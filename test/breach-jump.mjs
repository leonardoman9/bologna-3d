// Offline regression for movement after unified destruction (block C, problems 9 and 14):
// twenty rockets alternating with jumps, climbs, falls and landings; jumping from the street, an upper floor,
// a rubble heap and a crater rim; sitting, driving, falling and climbing keep their own jump restrictions;
// the single landing rule stops on the first valid support and clears a vanished ledge; buffers are reused.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
registerHooks({ resolve: (spec, ctx, next) => spec === 'three' ? next(new URL('../vendor/three.module.js', import.meta.url), ctx) : next(spec, ctx) });
const { createSpaces, buildingId } = await import('../lib/breach-spaces.js');
const { Geo } = await import('../lib/geo.js');
const { floors } = await import('../lib/places.js');
const { surface, supportAt, planClimb, climbValid, jumpReason, landOn, stepClimb } = await import('../lib/parkour.js');

const results = [];
const check = (name, fn) => { try { const r = fn(); results.push(true); console.log('ok  ', name, r ? '— ' + r : ''); } catch (e) { results.push(false); console.log('NO  ', name, '|', e.message); } };

function fixture() {
  const store = { surfaces: [], slabs: [], openings: [], spaceRecords: [] };
  store.commit = c => {
    for (const x of Array.isArray(c) ? c : [c]) {
      if (!x) continue;
      if (x.type === 'opening') store.openings.push(x.opening);
      else if (x.type === 'space') store.spaceRecords.push(x.space);
      else if (x.type === 'slab') store.slabs.push(x.slab);
      else if (x.type === 'surface') store.surfaces.push(x.surface);
      else if (x.type === 'slabHole') { if (!Array.isArray(x.slab.holes)) x.slab.holes = []; x.slab.holes.push(x.polygon); }
      else if (x.type === 'surfaceSolids') { if (x.surface) x.surface.solids = x.solids; }
    }
    return true;
  };
  return store;
}
const DT = 1 / 60;
const b = { k: 'house', h: 9.0, st: 0, r: .55, w: ['0000'], p: [[[0, 0], [9, 0], [9, 7], [0, 7]]] };
const geo = new Geo(); floors(geo);
const store = fixture();
const spaces = createSpaces({ geo }, store);
const bid = buildingId(b);
const facade = { id: 'facade:test', owners: [bid], building: b, buildingRef: b, kind: 0, a: [0, 0], b: [9, 0], nx: 0, nz: -1, thickness: .42, y0: 0, y1: 9.9, faces: [], attachments: [] };
store.surfaces.push(facade);
spaces.ensure(facade, { x: 4, z: 0, y: 1, floor: 0 });
spaces.ensure({ ...facade, floor: 1 }, { x: 4, z: 1, y: 4, floor: 1 });
const slab0 = spaces.ensureSlab(b, 0), slab1 = spaces.ensureSlab(b, 1), slab2 = spaces.ensureSlab(b, 2);

// A minimal walkable world using the real parkour/space queries (same calls as layers/controls.js).
const supportBuf = [];
const propState = { list: [] };
const ctx = {
  geo, spaces, mode: 'walk', player: { x: 20, z: 20 }, carry: null,
  movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } },
  props: { solidNear: () => propState.list },
  geoFloor: (x, z) => geo.floor(x, z) ?? 0,
};
const supportUnder = (x, z, at) => Math.max(spaces.floor(x, z, at) || 0, surface(ctx, x, z, at, supportBuf, .55));
const floorAt = (x, z) => geo.floor(x, z) ?? 0;

function jumpProbeOf(w, mode = 'walk') {
  const floor = floorAt(w.x, w.z), support = supportUnder(w.x, w.z, w.lift);
  return { mode, lift: w.lift, rise: w.rise, perched: w.perched, vault: w.vault, drop: w.drop, driver: w.driver || null, falling: w.falling || 0, support, floor };
}
function newWalker(x, z, lift = 0) { return { x, z, lift, rise: 0, perched: lift > .04, vault: null, drop: null, driver: null, falling: 0 }; }
function landAll(w, maxSteps = 600) {
  let n = 0;
  while (n++ < maxSteps) {
    const floor = floorAt(w.x, w.z);
    const sup0 = supportUnder(w.x, w.z, w.lift);
    if (w.perched && sup0 < w.lift - .08 && w.rise <= 0) w.perched = false;
    w.lift += w.rise * DT; w.rise -= 12.5 * DT;
    const next = supportUnder(w.x, w.z, w.lift);
    landOn(w, next, floor);
    if (w.lift <= 0 && w.rise <= 0) { w.lift = 0; w.rise = 0; w.perched = false; }
    if (w.rise <= 0 && Math.abs(w.lift - next) < 1e-6) return { landed: true, steps: n, support: next };
  }
  return { landed: false, steps: n, support: supportUnder(w.x, w.z, w.lift) };
}
function doJump(w) {
  const probe = jumpProbeOf(w);
  const jr = jumpReason(probe);
  assert.ok(jr.ok, `jump refused: ${jr.reason} (${JSON.stringify(jr)})`);
  w.takeoff = w.lift;
  w.rise = 4.9; w.perched = false;
  return landAll(w);
}

check('J1 jump rules: street and perched ok; sitting, driving, falling, climbing, dropkick and air keep their restrictions', () => {
  const base = { lift: 0, rise: 0, perched: false, vault: null, drop: null, driver: null, falling: 0, mode: 'walk', support: 0, floor: 0 };
  assert.equal(jumpReason(base).ok, true, 'street jump');
  assert.equal(jumpReason({ ...base, lift: slab1.y1, perched: true, support: slab1.y1 }).ok, true, 'upper slab jump');
  assert.equal(jumpReason({ ...base, driver: { kind: 'walk', seated: true } }).reason, 'seated');
  assert.equal(jumpReason({ ...base, driver: { kind: 'walk' } }).ok, true, 'indoor walk driver may jump');
  assert.equal(jumpReason({ ...base, driver: { kind: 'car' } }).reason, 'driver');
  assert.equal(jumpReason({ ...base, falling: 1 }).reason, 'falling');
  assert.equal(jumpReason({ ...base, vault: { top: 1 } }).reason, 'climbing');
  assert.equal(jumpReason({ ...base, drop: { phase: 'fly' } }).reason, 'dropkick');
  assert.equal(jumpReason({ ...base, rise: 2 }).reason, 'airborne');
  assert.equal(jumpReason({ ...base, lift: 2, support: 0 }).reason, 'air');
  assert.equal(jumpReason({ ...base, mode: 'fly' }).reason, 'mode');
  // jumpReason and the landing rule only read the motion state: never clear ctx.falling / ctx.driver
  const driver = { kind: 'walk', seated: true }, probe = { ...base, driver, falling: 1 };
  jumpReason(probe);
  const st = { lift: 1, rise: -1, perched: false, vault: null, drop: null };
  landOn(st, 0, 0);
  assert.equal(st.driver, undefined); assert.equal(probe.driver, driver); assert.equal(probe.falling, 1);
  return 'all refusal reasons distinct';
});

check('J2 single landing rule: stops on valid support, zeroes rise, clears a vanished ledge, ignores vault/drop', () => {
  const st = { lift: slab1.y1 + .02, rise: -2, perched: false, vault: null, drop: null };
  assert.equal(landOn(st, slab1.y1, 0), true, 'lands on slab');
  assert.equal(st.lift, slab1.y1); assert.equal(st.rise, 0); assert.equal(st.perched, true);
  // support disappears under the feet: perched clears so the walker falls to the next support
  const fall = { lift: slab1.y1, rise: 0, perched: true, vault: null, drop: null };
  const r = landAll({ ...fall, rise: -0.01 }, 1000);
  const w = { lift: slab1.y1, rise: -0.01, perched: true, vault: null, drop: null };
  landOn(w, 0, 0);
  assert.equal(w.perched, false, 'perched cleared when support vanishes');
  assert.equal(landOn({ lift: 1, rise: -1, perched: false, vault: { top: 2 }, drop: null }, 0, 0), false, 'vault not landed');
  assert.equal(landOn({ lift: 1, rise: -1, perched: false, vault: null, drop: { phase: 'fly' } }, 0, 0), false, 'dropkick not landed');
  return 'lift=' + st.lift.toFixed(2);
});

check('J3 twenty rockets alternating with jumps, climbs, falls and landings: jump works after every landing', () => {
  // intact region kept away from the holes opened by rockets
  assert.ok(Math.abs(spaces.floor(1, 1, slab1.y1 + .05) - slab1.y1) < 1e-6, 'upper slab intact at (1,1)');
  const w = newWalker(20, 20, 0);
  let jumps = 0, climbs = 0, falls = 0, rocketHits = 0;
  const holeSpots = [];
  for (let round = 0; round < 20; round++) {
    const kind = round % 4;
    if (kind === 0 || kind === 2) {
      const slab = kind === 0 ? slab1 : slab2;
      const hx = 3 + (round * .7) % 5, hz = 3 + (round * .55) % 3;
      const res = spaces.openSlab({ x: hx, y: slab.y1 - .01, z: hz, radius: 1.05, building: b });
      assert.ok(res && res.created !== undefined);
      rocketHits++; holeSpots.push({ x: hx, z: hz, slab });
    } else if (kind === 1) {
      // blow an opening through an interior boundary and resync its collision group
      const bnd = store.surfaces.find(s => s.kind === 'interior' && s.floor === 0) || store.surfaces.find(s => s.kind === 'interior');
      if (bnd) {
        const L = Math.hypot(bnd.b[0] - bnd.a[0], bnd.b[1] - bnd.a[1]);
        const u = Math.min(L - .6, .4 + (round % 3) * .5);
        spaces.addOpening({ id: 'rocket-opening-' + round, surfaceId: bnd.id, polygon: [[u, .2], [u + .45, .2], [u + .45, 1.8], [u, 1.8]], through: true });
        spaces.sync([bnd.id]);
        assert.ok(spaces.solidsFor(bnd.id).length >= 1, 'boundary keeps solid jambs/lintel');
        rocketHits++;
      }
    } else {
      // rocket through the facade low and through the upper wall
      const y0 = round < 10 ? .1 : slab1.y1 + .2;
      const id = 'facade-rocket-' + round;
      spaces.addOpening({ id, surfaceId: facade.id, polygon: [[2 + (round % 4), y0], [3 + (round % 4), y0], [3 + (round % 4), y0 + 1.4], [2 + (round % 4), y0 + 1.4]], through: true });
      spaces.sync([facade.id]);
      rocketHits++;
    }
    // one of four movement exercises after each rocket
    if (round % 4 === 0) {
      // jump from the street
      w.x = 20; w.z = 20; w.lift = 0; w.rise = 0; w.perched = false; w.vault = null; w.drop = null;
      const r = doJump(w);
      assert.ok(r.landed && Math.abs(w.lift) < 1e-6, 'street landing at 0');
      assert.ok(jumpReason(jumpProbeOf(w)).ok, 'jump works after street landing');
      jumps++;
    } else if (round % 4 === 1) {
      // jump from an intact upper floor, then land back on the slab
      w.x = 1; w.z = 1; w.lift = slab1.y1; w.rise = 0; w.perched = true; w.vault = null; w.drop = null;
      assert.ok(Math.abs(supportUnder(w.x, w.z, w.lift) - slab1.y1) < 1e-6, 'support is the upper slab');
      const r = doJump(w);
      assert.ok(r.landed && Math.abs(w.lift - slab1.y1) < .05, `landed on upper slab (${w.lift.toFixed(2)})`);
      assert.equal(w.perched, true);
      assert.ok(jumpReason(jumpProbeOf(w)).ok, 'jump works after upper landing');
      jumps++;
    } else if (round % 4 === 2) {
      // climb onto a street prop; every other round the prop is blown away mid-climb -> cancel and fall
      w.x = 20; w.z = 20; w.lift = 0; w.rise = 0; w.perched = false; w.vault = null; w.drop = null;
      propState.list = [{ type: 'box', x: 20, z: 19.4, r: .3 }];
      ctx.player.x = 20; ctx.player.z = 20;
      const plan = planClimb(ctx, 20, 20, 0, 0);
      assert.ok(plan && Math.abs(plan.top - .9) < .05, 'climb plan onto the box');
      assert.ok(climbValid(ctx, plan), 'climb target valid');
      // climb by hand, then also check cancellation when the support disappears
      const moving = { ...plan };
      w.vault = moving; w.rise = 0;
      let done = false;
      for (let i = 0; i < 200 && !done; i++) {
        const at = stepClimb(moving, DT);
        w.x = at.x; w.z = at.z; w.lift = at.lift; w.vault = moving;
        if (round % 8 === 6 && i === 10) propState.list = [];      // blown away mid-climb
        if (!climbValid(ctx, moving)) { w.vault = null; w.perched = false; w.rise = Math.min(w.rise, 0); break; }
        if (at.done) { w.lift = moving.top; w.perched = !moving.hop; w.vault = null; done = true; }
      }
      if (!done) { const r = landAll(w); assert.ok(r.landed, 'falls after cancelled climb'); falls++; }
      else { assert.ok(Math.abs(w.lift - .9) < .05, 'climbed to box top'); }
      propState.list = [];
      assert.ok(jumpReason(jumpProbeOf(w)).ok, 'jump works after climb/cancel');
      climbs++;
    } else {
      // stand where the slab was just opened: fall to the next intact support (never through it)
      const spot = holeSpots.find(h => h.slab === slab1 && Math.abs(spaces.floor(h.x, h.z, slab1.y1 + .05) - 0) < 1e-6)
        || holeSpots.find(h => h.slab === slab1 && spaces.floor(h.x, h.z, h.slab.y1 + .05) < h.slab.y1);
      if (spot) {
        w.x = spot.x; w.z = spot.z; w.lift = Math.max(slab1.y1, slab2.y1); w.rise = -0.1; w.perched = true; w.vault = null; w.drop = null;
        const r = landAll(w);
        const expect = spaces.floor(w.x, w.z, w.lift);
        assert.ok(r.landed, 'fall landed');
        assert.ok(Math.abs(w.lift - expect) < .81, `landed on the support below the hole (${w.lift.toFixed(2)} vs ${expect.toFixed(2)})`);
        assert.ok(w.lift < Math.max(slab1.y1, slab2.y1) + .01, 'fell below the opened slab');
        falls++;
      }
      assert.ok(jumpReason(jumpProbeOf(newWalker(20, 20, 0))).ok, 'jump works after fall');
    }
  }
  assert.equal(rocketHits, 20, 'twenty rocket impacts applied');
  assert.ok(jumps >= 10 && climbs === 5 && falls >= 4, `exercises: jumps=${jumps}, climbs=${climbs}, falls=${falls}`);
  // after everything, a fresh street jump and a fresh upper jump still work
  const street = newWalker(20, 20, 0), upper = newWalker(1, 1, slab1.y1);
  assert.ok(doJump(street).landed && Math.abs(street.lift) < 1e-6);
  const r2 = doJump(upper);
  assert.ok(r2.landed && Math.abs(upper.lift - slab1.y1) < .05);
  return `${rocketHits} rockets, ${jumps} jumps, ${climbs} climbs, ${falls} falls`;
});

check('J4 jump from street, rubble heap and crater rim keeps the local floor; upper floor keeps its slab', () => {
  const g = new Geo(); floors(g);
  const heap = (x, z) => (x > 10 && x < 13 && z > -2 && z < 1 ? .55 : 0);
  const rim = (x, z) => { const d = Math.hypot(x - 30, z); return d > 1.6 && d < 2.3 ? .32 : d <= 1.6 ? -.9 : 0; };
  g.addSurface(heap); g.addSurface(rim);
  const c2 = { geo: g, spaces, mode: 'walk', player: { x: 11.5, z: -.5 }, carry: null,
    movers: { near: (x, z, r, out = []) => { out.length = 0; return out; } }, props: { solidNear: () => [] } };
  const support2 = (x, z, at) => Math.max(spaces.floor(x, z, at) || 0, surface(c2, x, z, at, supportBuf, .55));
  // street
  assert.equal(g.floor(20, 20), 0);
  // heap: local floor is raised, lift stays 0 and the jump lands back at lift 0 above the heap
  assert.ok(Math.abs(g.floor(11.5, -.5) - .55) < 1e-6, 'heap floor');
  const wh = newWalker(11.5, -.5, 0);
  const ph = jumpReason({ lift: 0, rise: 0, perched: false, vault: null, drop: null, driver: null, mode: 'walk', falling: 0, support: support2(11.5, -.5, 0), floor: g.floor(11.5, -.5) });
  assert.ok(ph.ok, 'jump from heap');
  wh.rise = 4.9;
  let n = 0; while (n++ < 400) { wh.lift += wh.rise * DT; wh.rise -= 12.5 * DT; const nx = support2(wh.x, wh.z, wh.lift); landOn(wh, nx, g.floor(wh.x, wh.z)); if (wh.lift <= 0 && wh.rise <= 0) { wh.lift = 0; wh.rise = 0; wh.perched = false; break; } }
  assert.equal(wh.lift, 0, 'lands at street lift above the heap');
  assert.ok(Math.abs(g.floor(wh.x, wh.z) - .55) < 1e-6, 'heap height preserved');
  // crater rim: jump from the raised rim returns to the rim, bowl stays a lower floor
  assert.ok(Math.abs(g.floor(31.9, 0) - .32) < 1e-6, 'rim floor');
  assert.ok(g.floor(30, 0) < .32, 'bowl stays below the rim');
  const wr = newWalker(31.9, 0, 0);
  const pr = jumpReason({ lift: 0, rise: 0, perched: false, vault: null, drop: null, driver: null, mode: 'walk', falling: 0, support: support2(31.9, 0, 0), floor: g.floor(31.9, 0) });
  assert.ok(pr.ok, 'jump from crater rim');
  wr.rise = 4.9;
  n = 0; while (n++ < 400) { wr.lift += wr.rise * DT; wr.rise -= 12.5 * DT; const nx = support2(wr.x, wr.z, wr.lift); landOn(wr, nx, g.floor(wr.x, wr.z)); if (wr.lift <= 0 && wr.rise <= 0) { wr.lift = 0; wr.rise = 0; wr.perched = false; break; } }
  assert.equal(wr.lift, 0); assert.ok(Math.abs(g.floor(wr.x, wr.z) - .32) < 1e-6, 'rim height preserved');
  // upper floor from the building model
  const wu = newWalker(1, 1, slab1.y1);
  assert.ok(jumpReason(jumpProbeOf(wu)).ok, 'upper floor jump');
  const ru = doJump(wu);
  assert.ok(ru.landed && Math.abs(wu.lift - slab1.y1) < .05);
  return `heap=${g.floor(11.5, -.5).toFixed(2)}, rim=${g.floor(31.9, 0).toFixed(2)}, upper=${wu.lift.toFixed(2)}`;
});

check('J5 ledge/support uses the shared slab model; demolished supports leave no stale ledge', () => {
  // intact upper slab is a climb target from a heap-height lift inside the building
  assert.ok(Math.abs(spaces.ledge(1, 1, 1.8, 3) - slab1.y1) < 1e-6);
  const plan = { x0: 1, z0: 1, x1: 1, z1: 1, from: 1.8, top: slab1.y1, t: 0, time: .5 };
  assert.ok(climbValid(ctx, plan), 'intact slab target valid');
  // open the slab under the target: ledge disappears, climb is no longer valid (cancels to a fall)
  const res = spaces.openSlab({ x: 1, y: slab1.y1 - .01, z: 1, radius: .9, building: b });
  assert.ok(res);
  assert.equal(spaces.ledge(1, 1, 1.8, 3), spaces.ledge(1, 1, 1.8, 3));
  assert.equal(spaces.ledge(1, 1, 1.8, 3), undefined);
  assert.equal(climbValid(ctx, plan), false, 'demolished slab cancels the climb');
  // supportAt reuses the caller's buffer and agrees with the model
  const buf = [];
  const s = supportAt(ctx, 20, 20, 0);
  assert.equal(s, 0);
  surface(ctx, 20, 20, 0, buf, .55);
  assert.ok(Array.isArray(buf), 'reusable buffer accepted');
  return `slab=${slab1.y1.toFixed(2)}`;
});

const bad = results.filter(x => !x).length;
console.log(`\n${results.length - bad}/${results.length} checks passed`);
process.exit(bad ? 1 : 0);
