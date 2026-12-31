// Fire and blast. An explosion (lib/vehicle-fx.js calls ctx.fire.blast) pushes and damages what is round it: vehicles (which catch
// and go off in turn after a few seconds), people, street furniture, lamps, signals and signs, trees, portico supports and walls.
// Fire then creeps over what can burn (trees, bushes, wooden and plastic things, other vehicles), within hard limits: so many
// flames at once, a budget of ignitions for each accident, every fire running out of fuel, rain putting it out sooner.
// What burnt stays black.
import { ON } from '../lib/vehicles.js';
import { otherLevel } from '../lib/geo.js';
import * as THREE from 'three';
import { prewarm, deferBoot } from '../lib/prewarm.js';
import { Particles, SMOKE, FLAME, SPARK, EMBER } from '../lib/vehicle-fx.js';
import { blastFX } from '../lib/blast-fx.js';
import { createDamageSkin } from '../lib/damage-skin.js';
import { damageVehicle } from '../lib/vehicle-damage.js';
import { struck } from '../lib/blow.js';
import { inPoly } from '../lib/geo.js';
import { MODE } from '../lib/game-mode.js';
import { queryDamage, getDamageStore, getDamageSpaces, damageApplied } from '../lib/breach-hit.js';
import { createShockwave, couplingFor, structuralPower } from '../lib/shockwave.js';

const R = Math.random, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
const RADIUS = 9, CHAIN = 3, BUDGET = 14, MORE = 3, GEN = 4;      // metres a blast is felt; explosions in a row; ignitions per accident; further vehicles one accident can set alight; steps of spreading
const CRESCENTONE = [[[-19.2, -17.4], [53.6, -1], [45.6, 38.6], [-28.4, 21.8]]];
const FIRES = [5, 8, 14], CARS = [3, 4, 6], FLAMES = [3, 5, 9];      // by quality: fires, vehicles alight, flame emission
// how readily a thing of the street catches (props types, layers/streetlife.js); what is not listed does not burn
const FLAM = { bench: 1, bin: 1.3, recycle: 1.1, chair: .9, table: .8, parasol: 1.4, crate: 1.5, box: 1.8, stall: 1.4, planter: .6, flowers: .9, shrub: 1.3, hedge: 1.1, kiosk: .8, poster: .9, menu: 1, bike: .35, cone: .5 };

function blotch() {                              // a ragged round patch of soot, as a transparency map
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); let seed = 91; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128);
  const dot = (x, y, s, a) => { const q = g.createRadialGradient(x, y, 0, x, y, s); q.addColorStop(0, `rgba(255,255,255,${a})`); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - s, y - s, s * 2, s * 2); };
  dot(64, 64, 52, .95); for (let i = 0; i < 60; i++) { const a = r() * 6.28, d = 10 + r() * 34; dot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 5 + r() * 15, .25 + r() * .45); }
  for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = 30 + r() * 24; dot(64 + Math.cos(a) * d, 64 + Math.sin(a) * d, 2 + r() * 5, .4); }
  g.lineCap = 'round'; for (let i = 0; i < 70; i++) { const a = r() * 6.28, from = 8 + r() * 24, to = from + 6 + r() * 26; g.strokeStyle = `rgba(255,255,255,${.12 + r() * .3})`; g.lineWidth = .6 + r() * 2.6; g.beginPath(); g.moveTo(64 + Math.cos(a) * from, 64 + Math.sin(a) * from); g.lineTo(64 + Math.cos(a) * to, 64 + Math.sin(a) * to); g.stroke(); }   // what was thrown out
  return new THREE.CanvasTexture(c);
}

export async function add(ctx) {
  const { geo, scene, camera, bus } = ctx;
  if (!ctx.fx) return;
  const fx = ctx.fx, P = new Particles(ctx, 900), fires = [], tasks = [], lit = new Set(), spent = new WeakSet(), heat = new Map();
  const stats = { blasts: 0, ignited: 0, chained: 0, props: 0, posts: 0, trees: 0, columns: 0, walls: 0, people: 0, ms: 0 };
  let clock = 0, blastSeq = 0;
  const q = () => clamp(ctx.quality ?? 2, 0, 2), floor = (x, z) => geo.roadFloor?.(x, z) || 0;
  const rainAt = (x, z) => ctx.weather && !ctx.weather.covered?.(x, z) ? ctx.weather.rain || 0 : 0, damp = () => ctx.weather?.wet || 0;
  const indoors = () => !!ctx.indoor || ctx.driver?.kind === 'walk';

  // ---- one shockwave core for occlusion, falloff, material coupling and dedupe (lib/shockwave.js)
  const shock = createShockwave(ctx, { radius: RADIUS });
  const { blocked, separated, blockedBefore, sightBlocked } = shock;
  const sepOut = {};
  // ---- marks left behind: soot on the ground (one draw call, oldest overwritten) and, on whatever is drawn round a
  // blast, the skin of the damage (lib/damage-skin.js)
  const soot = blotch(), skin = ctx.damageSkin = createDamageSkin(ctx);
  function decals(n, segments, flat) {
    const g = new THREE.PlaneGeometry(1, 1, segments, segments); if (flat) g.rotateX(-Math.PI / 2);
    const m = new THREE.MeshBasicMaterial({ color: '#070605', alphaMap: soot, transparent: true, opacity: .86, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const mesh = new THREE.InstancedMesh(g, m, n); mesh.frustumCulled = false; mesh.layers.enableAll(); mesh.count = 0; mesh.visible = false; mesh.renderOrder = flat ? -4 : 1; scene.add(mesh); mesh.userData.i = 0; return mesh;
  }
  const marks = decals(48, 8, true), dummy = new THREE.Object3D();
  function place(mesh, x, y, z, yaw, w, h, flat) {
    const i = mesh.userData.i++ % mesh.instanceMatrix.count; dummy.position.set(x, y, z); dummy.rotation.set(0, yaw, 0); dummy.scale.set(w, flat ? 1 : h, flat ? h : 1); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    mesh.count = Math.max(mesh.count, i + 1); mesh.visible = true; mesh.instanceMatrix.needsUpdate = true;
  }
  const spots = [];
  function scorch(x, z, size) {
    if (geo.inBuilding(x, z) || ctx.craters?.at(x, z, .3)) return;      // a crater is burnt black by itself
    for (const s of spots) if (Math.hypot(s.x - x, s.z - z) < Math.min(s.size, size) * .3) return;       // already black
    const spot = { x, z, size, i: marks.userData.i % marks.instanceMatrix.count }; spots.push(spot); if (spots.length > 48) spots.shift();
    // steps of paving (the Crescentone) are part of the floor
    place(marks, x, Math.max(geo.floor?.(x, z) || 0, floor(x, z)) + .03, z, R() * 6.28, size, size * (.8 + R() * .3), true);
  }
  // far behind one's back the street is clean again, like the rest of the damage (layers/mend.js)
  (ctx.menders ||= []).push(far => {
    const none = new THREE.Matrix4().makeScale(0, 0, 0);
    for (let k = spots.length - 1; k >= 0; k--) if (far(spots[k].x, spots[k].z)) { marks.setMatrixAt(spots[k].i, none); marks.instanceMatrix.needsUpdate = true; spots.splice(k, 1); }
  });

  // ---- the explosion seen (lib/blast-fx.js), and the flash in the eyes
  const boom = blastFX(ctx, P);
  const veil = document.createElement('div'), red = document.createElement('div');
  for (const [el, bg] of [[veil, '#ffe7bd'], [red, 'radial-gradient(ellipse at center, rgba(90,0,0,0) 38%, rgba(130,8,0,.72) 100%)']]) { el.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:4;opacity:0;display:none;background:${bg}`; document.body.append(el); }
  const glows = [];

  // ---- the player: hurt, shaken, thrown down, never killed
  const body = ctx.hurt = { health: 1, last: -99, flash: 0, shake: 0, vx: 0, vz: 0 };
  // The flash and the blast effects expire by monotonic deadline (performance.now), checked by a single
  // shared watchdog while anything is active: if update() throws, is paused or the mode changes, the veil
  // still reaches opacity 0 and hides, and rings/glows/lights are released. No timer per particle.
  const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const FLASH_DECAY = 9, FLASH_MIN = .015;
  const flash = { peak: 0, start: 0, until: 0 };
  let watchdogTimer = null;
  const flashTtl = peak => (peak > FLASH_MIN ? (-Math.log(FLASH_MIN / peak) / FLASH_DECAY) * 1000 + 30 : 0);
  const flashAt = now => {
    if (!(flash.peak > 0) || !Number.isFinite(flash.peak)) return 0;
    const age = Math.max(0, (now - flash.start) / 1000);
    const v0 = flash.peak * Math.exp(-FLASH_DECAY * age);
    return Number.isFinite(v0) && v0 > FLASH_MIN ? v0 : 0;
  };
  const overlay = (el, o) => {
    const v = Number.isFinite(o) ? Math.max(0, Math.min(1, o)) : 0;
    const on = v > .015;
    if (on) el.style.opacity = v.toFixed(2); else el.style.opacity = '0';
    const shown = el.style.display === 'block'; if (on !== shown) el.style.display = on ? 'block' : 'none';
  };
  function syncOverlays(now) {
    const f = flashAt(now);
    body.flash = f;
    const fix = (v, lo, hi, fallback) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback;
    const walk = ctx.mode === 'walk';
    const health = fix(body.health, 0, 1, 1), shake = fix(body.shake, 0, 1, 0);
    const hurt = walk ? fix((1 - health) * 1.1 + shake * .25, 0, 1, 0) : 0;
    overlay(veil, f);
    overlay(red, hurt);
    try { boom.expire(now); } catch { /* effect expiry must never break the frame */ }
  }
  function nextOverlayExpiry(now) {
    let d = Infinity;
    if (flash.peak > 0 && flash.until > now) d = flash.until;
    try { const b = boom.nextExpiry(now); if (Number.isFinite(b) && b < d) d = b; } catch { /* optional */ }
    return d;
  }
  function scheduleWatch() {
    if (watchdogTimer != null) return;
    const now = nowMs();
    const until = nextOverlayExpiry(now);
    if (!Number.isFinite(until)) return;
    // poll at most every 250 ms while active so a mode change or a stalled update is noticed promptly
    const delay = Math.max(1, Math.min(250, Math.ceil(until - now) + 2));
    watchdogTimer = setTimeout(watchdog, delay);
    try { watchdogTimer?.unref?.(); } catch { /* browser timers have no unref */ }
  }
  function watchdog() {
    watchdogTimer = null;
    const now = nowMs();
    syncOverlays(now);
    if (nextOverlayExpiry(now) < Infinity) scheduleWatch();
  }
  function triggerFlash(intensity) {
    if (!(intensity > 0) || !Number.isFinite(intensity)) return;
    const k = Math.max(0, Math.min(1, intensity));
    if (k <= FLASH_MIN) return;
    const now = nowMs();
    const current = flashAt(now);
    const peak = Math.max(current, k);
    flash.peak = peak; flash.start = now; flash.until = now + flashTtl(peak);
    syncOverlays(now);
    scheduleWatch();
  }
  function knockdown(dx, dz, speed, dur) {
    if (ctx.driver || ctx.mode !== 'walk') return;
    let x = ctx.player.x, z = ctx.player.z, vx = dx * speed, vz = dz * speed, t = 0, yaw = ctx.player.yaw;
    const end = () => { ctx.driver = null; ctx.placePlayer(x, z, yaw); };
    const down = ctx.driver = body.down = { key() {}, leave: end, update(dt, input) {
      t += dt; yaw = input.yaw; [x, z] = geo.move(x, z, vx * dt, vz * dt, .32, .4); const k = Math.exp(-3.2 * dt); vx *= k; vz *= k;
      const low = t < .35 ? (t / .35) ** 2 : t > dur - .9 ? clamp((dur - t) / .9, 0, 1) : 1, y = (geo.floor?.(x, z) || 0) + lerp(1.7, .34, low);
      camera.position.set(x, y, z); camera.rotation.set(input.pitch + .3 * low, yaw, .55 * low, 'YXZ');
      const Q = ctx.player; Q.x = x; Q.z = z; Q.yaw = yaw; Q.speed = Q.lift = 0; ctx.focus.set(x, 0, z);
      if (t >= dur) end();
    } };
    return down;
  }
  // amount of health lost; (dx, dz) away from the cause; blow 0..1
  body.hit = (amount, dx = 0, dz = 0, blow = 0) => {
    if (ctx.mode !== 'walk') return;
    if (!MODE.invincible) body.health = Math.max(0, body.health - amount);
    body.last = clock; body.shake = Math.max(body.shake, Math.min(1, blow + amount * 2));      // still shaken and thrown
    if (ctx.driver) { body.health = Math.max(.2, body.health); return; }      // already thrown (or climbing out): no worse than that
    if (blow > .45 || body.health <= 0) { const out = body.health <= 0; knockdown(dx, dz, 4 + 7 * blow, out ? 5.5 : 1.7 + blow); if (out) body.health = .35; }
    else if (blow > .08) { body.vx += dx * blow * 9; body.vz += dz * blow * 9; }
  };

  // ---- fires
  const incident = () => ({ left: BUDGET, cars: MORE });
  // t: {kind: 'tree'|'prop'|'fuel', obj, x, z, y, r, fuel (seconds)}
  function light(t, gen = 0, inc = incident()) {
    if (gen > GEN || inc.left <= 0 || fires.length >= FIRES[q()] || t.obj && (lit.has(t.obj) || spent.has(t.obj))) return false;
    inc.left--; stats.ignited++; if (t.obj) { lit.add(t.obj); heat.delete(t.obj); }
    fires.push({ ...t, gen, inc, t: 0, I: 0, fl: 0, sm: 0, em: 0, phase: R() * 9 });
    if (t.kind === 'fuel') scorch(t.x, t.z, t.r * 3);
    return true;
  }
  function lightTree(post, gen, inc) {
    const T = ctx.trees?.at(post.x, post.z); if (!T || T.lift || ctx.felling?.state.get(post)?.level === 3) return false;
    return light({ kind: 'tree', obj: post, x: T.x, z: T.z, y: T.cy * T.ky, r: clamp(T.r * T.k * .72, .7, 2.6), fuel: 30 + R() * 16 }, gen, inc);
  }
  function lightProp(o, gen, inc) {
    if (!FLAM[o.type] || o.burnt || o.state >= 3) return false;
    const small = o.type === 'chair' || o.type === 'box' || o.type === 'flowers' || o.type === 'menu' || o.type === 'cone';
    return light({ kind: 'prop', obj: o, x: o.x, z: o.z, y: .45, r: small ? .3 : o.type === 'hedge' || o.type === 'stall' || o.type === 'kiosk' ? .8 : .5, fuel: (small ? 12 : 22) + R() * 10 }, gen, inc);
  }
  function burnOut(f) {
    if (f.obj) { lit.delete(f.obj); spent.add(f.obj); }
    boom.smoulder(f.x, f.z, f.t < f.fuel * .35 ? 8 : 18);
    if (f.t < f.fuel * .35) return;                       // put out early: only singed
    if (f.kind === 'tree') { ctx.felling?.char(f.obj); scorch(f.x, f.z, 2.6); }
    else if (f.kind === 'prop') { ctx.props?.char(f.obj); scorch(f.obj.x, f.obj.z, Math.max(1.2, f.r * 2.6)); }
  }
  // set a vehicle alight: the engine burns and it goes off `fuse` seconds later
  function fireCar(o, fuse, chain, inc) {
    if (!o) return false; if (o.slot) { o = ctx.traffic?.wake(o); }
    if (!o?.t || o.t.two || o.burnt || o.dead || o.fire !== undefined || chain > CHAIN || fx.burning.length >= CARS[q()] || inc && inc.cars <= 0) return false;
    if (inc && chain) inc.cars--; o.chain = chain; o.incident = inc; o.dmg = Math.max(o.dmg || 0, .78); o.fire = 0; fx.ignite(o); o.fuse = fuse; if (chain) stats.chained++; return true;
  }
  const vehicleOf = m => m.ref === 'player' ? ctx.traffic?.driving?.v : m.ref;

  // ---- an explosion
  const around = [], things = [], posts = [];
  const later = (delay, f, heavy = false) => tasks.push({ at: clock + delay, f, heavy });
  // power: a warhead brings down more than a car going up; height: a blast high on a wall reaches less far down the street
  function blast(x, z, { source = null, own = false, power = 1, height = 0, quiet = false, deep = !!source?.deep, panicR = 16, panicT = 4, bang = true, id = null, targetId = null, direct = null } = {}) {
    const t0 = performance.now(), inc = source?.incident || incident(), chain = (source?.chain || 0) + 1, f = ctx.focus, near = Math.hypot(x - f.x, z - f.z) < 260; stats.blasts++;
    const high = Math.max(0, height - 2), wave = d => d / 55;
    if (!near) return true;
    // below the street (`deep`) the same blast meets the same things, but only those down there: the street, its
    // furniture and its walls stand on the same (x, z), one floor up
    if (!deep) {
      ctx.balconies?.hit(x, height, z, 4.5);      // what hangs on the walls comes down (layers/buildings.js)
      ctx.lights?.blast?.(x, height, z, 6);
      ctx.signBlast?.(x, height, z, 6);
      if (!quiet) ctx.towers?.blast?.(x, Math.max(1, height || 1), z);      // soot on a tower close by (layers/towers.js)
    }
    if (!deep && !quiet) ctx.curated?.blast(x, Math.max(.6, height || 1) + (ctx.geo.height?.(x, z) || 0), z, power);      // hand-made places (lib/breach-curated.js)
    // a car going up below the street breaks what is round it (a rocket does it where it strikes: lib/weapon-bazooka.js)
    if (deep && source) ctx.stationWreck?.(x, z, source);
    // the height of the floor it happens on: what stands on another level does not feel it
    const low = deep ? height || (source ? geo.vfloor(source, x, z) : 0) : 0, ground = geo.height?.(x, z) ?? 0;
    const by = deep ? low + 1 : Math.max(.5, height || 1);
    // one wave for the whole blast: falloff, material coupling, occlusion and dedupe are shared by every target
    const sw = shock.begin({ x, y: by, z, power, radius: RADIUS, height: height || 0, deep, low, id, targetId, direct });
    const ignoreDirect = sw.ignore, k = d => sw.falloff(d);
    // one occlusion test for every level: deep blasts use the store/spaces only (street walls stay above)
    const occluded = (tx, ty, tz) => deep ? separated(x, by, z, tx, ty, tz, ignoreDirect) : (blocked(x, z, tx, tz) || separated(x, by, z, tx, ty, tz, ignoreDirect));
    // vehicles: shoved, dented, and the close ones catch
    ctx.movers.near(x, z, RADIUS + 3, around);
    for (const m of around.slice()) {
      const vo = vehicleOf(m);
      if (!!vo?.deep !== deep) continue;
      const vf = deep ? (geo.vfloor(vo || m, m.x, m.z) ?? low) : 0;
      if (deep && otherLevel(vf, low, deep)) continue;
      if (occluded(m.x, deep ? vf + .9 : .9, m.z)) continue;
      if (m.kind === 'tram' || m.kind === 'bus') {
        const d = Math.hypot(m.x - x, m.z - z) || 1, kt = k(d - m.hl);
        if (kt > .05) ctx.transit?.derail?.(m.ref, x, z, (m.x - x) / d, (m.z - z) / d, 7 * kt * power);
        if (k(Math.hypot(m.x - x, m.z - z) - m.hl) > .05) ctx.transit?.alarm?.(m.ref, x, z);
        continue;
      }
      if (m.kind === 'ped') continue;
      let o = vo; if (!o) continue;
      if (m === source?.m || sw.isDirect(o) || sw.isDirect(m) || !sw.claim('vehicle', o)) continue;
      const dx = m.x - x, dz = m.z - z, d = Math.hypot(dx, dz) || 1;
      const kk = Math.sqrt(Math.max(0, sw.force(d - (m.hl + m.hw) / 2, 'vehicle')));
      if (kk <= .05) continue;
      if (o.slot) o = ctx.traffic?.wake(o); if (!o?.t || o.burnt) continue;
      const player = o === ctx.traffic?.driving?.v, push = kk * Math.min(7, 9000 / o.t.mass), much = push * o.t.mass;
      struck(o, dx / d * much, dz / d * much, (o.t.h || 1.5) / 2, .5 * much * push);      // the wave presses on the whole flank
      o.vx += dx / d * push; o.vz += dz / d * push;
      if (!player) ctx.traffic.knock(o, o.vx, o.vz, (R() - .5) * 2.4 * kk);
      // whoever rides a bicycle, a scooter or a motorbike is thrown off it
      if (!player && o.t.two && kk > .1 && o.flags & ON.DRIVER && o.driver !== false) { o.driver = false; o.lost = true; o.flags &= ~ON.DRIVER; ctx.bus.emit('eject', { x: o.x, z: o.z, yaw: o.yaw, vx: dx / d * (5 + 8 * kk), vz: dz / d * (5 + 8 * kk) }); }
      const was = o.fire; damageVehicle(o, 4 + 10 * kk, m.x - dx / d * m.hw, m.z - dz / d * m.hw);
      // damage alone may light the engine (lib/vehicle-damage.js): the limits of the accident hold for that too
      if (was === undefined && o.fire !== undefined) { fx.quench(o); o.dmg = .92; if (fireCar(o, 3 + R() * 3, chain, inc)) continue; }
      if (o.t.two) { if (kk > .5 && !deep) later(.4, () => light({ kind: 'fuel', x: o.x, z: o.z, y: .2, r: .6, fuel: 14 }, 1, inc)); continue; }
      // the driver of a car that is about to burn gets out; the player has time to do the same
      if (kk > .42 && !quiet) fireCar(o, (player ? 4 : 1.2) + R() * 2 + d * .2, chain, inc);
      else if (o.fire !== undefined && o.incident === undefined) { o.chain = chain; o.incident = inc; }
    }
    // whatever lies about (rubble, broken bits, knocked over things) jumps and tumbles
    const fling = (at, m) => { const dx = at[0] - x, dz = at[2] - z, d = Math.hypot(dx, dz) || 1, s = (6 + 9 * power) * clamp(1 - d / 7, .15, 1) / (1 + m / 60); return { x: dx / d * s + (R() - .5) * 2, y: s * (.45 + R() * .5), z: dz / d * s + (R() - .5) * 2 }; };
    const spin = () => ({ x: (R() - .5) * 14, y: (R() - .5) * 10, z: (R() - .5) * 14 });
    if (deep || height < 3) for (const t of [...(ctx.loose?.near(x, z, 6) || [])]) {
      if (otherLevel(t.py, low, deep) || sw.isDirect(t) || occluded(t.px, t.py, t.pz) || !sw.claim('loose', t)) continue;
      const b = t.on === undefined ? ctx.loose.wake(t) : t; if (!b?.on || !b.rb || b.carried) continue; const v = fling([b.px, b.py, b.pz], b.mass || 1);
      const cs = Math.sqrt(couplingFor('loose')); v.x *= cs; v.y *= cs; v.z *= cs;
      b.rb.setLinvel(v, true); b.rb.setAngvel(spin(), true); b.vx = v.x; b.vy = v.y; b.vz = v.z; b.cap = Math.hypot(v.x, v.y, v.z) + 4; b.calm = 0; b.young = 0; b.age = 0;
    }
    for (const q of ctx.indoorProps?.live || []) {
      if (!q.rb || q.opt.fixed || q.carried || Math.hypot(q.at.x - x, q.at.z - z) > 5 || otherLevel(q.floor - ground, low, deep) || sw.isDirect(q) || occluded(q.at.x, q.at.y, q.at.z) || !sw.claim('indoorProp', q)) continue; const v = fling([q.at.x, q.at.y, q.at.z], q.mass || 10);
      const cs = Math.sqrt(couplingFor('prop')); v.x *= cs; v.y *= cs; v.z *= cs;
      q.rb.wakeUp?.(); q.rb.setLinvel(v, true); q.rb.setAngvel(spin(), true); ctx.indoorProps.displaced?.(q);
    }
    // people: thrown down near, running further off
    // (below the street `height` is the floor's, or that of the vehicle that went up)
    ctx.people?.wake?.(x, z, RADIUS, deep ? low + 1 : undefined);
    if (!deep) ctx.people?.wakeLight?.(x,z,RADIUS,low+1);
    const folk = ctx.people?.list;
    if (folk) for (const p of folk) { const dx = p.x - x, dz = p.z - z; if (Math.abs(dx) > RADIUS || Math.abs(dz) > RADIUS) continue; const d = Math.hypot(dx, dz) || 1, kk = Math.sqrt(Math.max(0, sw.force(d, 'person'))); if (kk < .12 || p.hidden || !!p.deep !== !!deep || otherLevel(p.fl || 0, low, deep) || sw.isDirect(p) || !sw.claim('person', p)) continue; if ((!deep && !p.own?.room && blocked(x, z, p.x, p.z)) || separated(x, by, z, p.x, (p.fl || 0) + .9, p.z, ignoreDirect)) continue;
      const s = 3 + 8 * kk; ctx.people.knock(p, dx / d * s, dz / d * s, kk > .6 ? 1 : 0, { h: 1.1, spread: 1.4, base: .7, up: .8 + 2.4 * kk, max: 12 }); ctx.people.hurt?.(p, 170 * kk - 10, dx / d, dz / d, 1, 'explosion'); stats.people++; }
    if (!deep) { ctx.people?.panic?.(x, z, panicR, panicT); if (bang) ctx.bus.emit('bang', { x, z, r: 70, kind: 'blast' }); }
    // the player on foot
    if (ctx.mode === 'walk' && !indoors() && !otherLevel(ctx.player.floor || 0, low, deep)) { const p = ctx.player, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1, kk = k(d);
      if (kk > .02 && !occluded(p.x, (p.floor || 0) + .9, p.z)) body.hit(kk * (own ? .3 : .75) /* thrown clear of one's own car: nothing worse */, dx / d, dz / d, kk);
      if (d < 16) ctx.audio?.play?.('ring', clamp(1 - d / 16, .15, 1)); }
    // street furniture, nearest first
    if (!deep && ctx.props?.near) {
      ctx.props.near(x, z, RADIUS, things); things.sort((a, b) => (a.x - x) ** 2 + (a.z - z) ** 2 - ((b.x - x) ** 2 + (b.z - z) ** 2));
      let n = [10, 22, 40][q()];
      for (const o of things) {
        if (n <= 0) break; if (o.state >= 3) continue; const d = Math.hypot(o.x - x, o.z - z) || 1, kk = Math.sqrt(Math.max(0, sw.force(d, 'prop'))); if (kk < .08) continue;
        if (sw.isDirect(o) || !sw.claim('prop', o) || blocked(x, z, o.x, o.z) || separated(x, by, z, o.x, .5, o.z, ignoreDirect)) continue; n--;
        later(wave(d), () => {
          if (o.state >= 3) return; const push = 11000 * kk * kk, mass = o.M.mass, dx = o.x - x, dz = o.z - z, l = Math.hypot(dx, dz) || 1;
          if (mass > 0 && (o.state === 2 || push >= o.hold)) { const s = kk * 11 * Math.min(1, Math.sqrt(25 / Math.max(4, mass))) + kk * 2; if (ctx.props.knock(o, dx / l * s, dz / l * s, push, kk * 5.5)) stats.props++; }
          if (kk > .45 && R() < kk * (FLAM[o.type] || 0) * .75) later(.3 + R(), () => lightProp(o, 0, inc));
          if (d < 2) ctx.props.char?.(o);      // right by the blow it is left black, standing or not
        });
      }
    }
    // what is rooted: lamps, signals, signs and stops snap; trees lose boughs or come down; portico supports chip or give way
    posts.length = 0; if (!deep) for (const p of geo.posts.near(x, z, RADIUS)) posts.push(p);
    for (const p of posts) {
      if (p.off || !(p.r > 0) || p.owner || sw.isDirect(p)) continue; const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, kk = sw.falloff(d); if (kk < .15) continue;
      if (blocked(x, z, p.x, p.z) || separated(x, by, z, p.x, .7, p.z, ignoreDirect)) continue;
      if (p.tree || p.col) { const col = !!p.col, cls = col ? 'column' : 'tree';
        if (!sw.claim(col ? 'column' : 'tree', p)) continue;
        if (col && !p.tree) { /* portico supports: breakables/colonne own them, never a generic wall or crater */ }
        const strength = couplingFor(cls);
        later(wave(d), () => { if (p.off) return; const speed = 3 + 8 * kk * Math.sqrt(strength), momentum = (col ? 27000 : 19000) * power * kk * kk * strength;
          if (ctx.breakables?.hit(p, null, speed, dx / d, dz / d, p.x + dx / d * p.r, p.z + dz / d * p.r, momentum / speed)) stats[col ? 'columns' : 'trees']++;
          if (!col && kk > .5 && R() < kk * .9) later(.4 + R(), () => lightTree(p, 0, inc)); }, true);
        continue; }
      if (!sw.claim('post', p)) continue;
      const strength = couplingFor('post');
      const need = p.pole ? p.need : p.lamp !== undefined ? 4200 : p.stopHit?.need || p.wireHit?.need || p.signHit?.need || p.snap?.need || 0, momentum = (p.lamp !== undefined || p.pole || p.signHit ? 40000 : 16000) * power * kk * kk * strength;
      if (need && momentum > need) later(wave(d), () => { if (p.off || !(p.r > 0)) return; const speed = 4 + 7 * kk * Math.sqrt(strength);
        bus.emit('crash', { x: p.x, z: p.z, nx: dx / d, nz: dz / d, speed, kind: 'post', wall: null, post: p, vehicle: null, mass: momentum / speed, need, taken: false }); p.r = Math.min(p.r, -99); stats.posts++; }, true);
    }
    // walls: registry candidates when the unified store is mounted, legacy walls otherwise
    const walls = [], store = getDamageStore(ctx), spaces = store ? getDamageSpaces(ctx, store) : null;
    const p2 = q => Array.isArray(q) ? q : q && q.x !== undefined ? [q.x, q.z] : null;
    if (!quiet && !deep) {
      if (store) {
        const list = queryDamage(ctx, x, z, 7);
        for (let i = 0; i < list.length; i++) {
          const item = list[i], rec = item.record; if (!rec || rec.off) continue;
          if (sw.ignoresId(rec.id) || sw.isDirect(rec)) continue;      // already struck by this projectile
          if (item.type === 'slab') {
            const sy0 = Number.isFinite(rec.y0) ? rec.y0 : 0, sy1 = Number.isFinite(rec.y1) ? rec.y1 : 0;
            if (!rec.polygon || rec.kind === 'ground') continue;      // the floor of a house is dug, never holed (lib/craters.js)
            // nearest point of the slab polygon to the blast (bounding box clamp when inside, centroid otherwise)
            let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, sx = 0, sz = 0, n = 0;
            const poly = rec.polygon, pts = Array.isArray(poly[0]) ? (Array.isArray(poly[0][0]) ? poly[0] : poly) : null;
            if (!pts) continue;
            for (const q of pts) { const qx = q[0], qz = q[1]; minX = Math.min(minX, qx); maxX = Math.max(maxX, qx); minZ = Math.min(minZ, qz); maxZ = Math.max(maxZ, qz); sx += qx; sz += qz; n++; }
            let cx = clamp(x, minX, maxX), cz = clamp(z, minZ, maxZ);
            if (!inPoly(cx, cz, [pts])) { cx = sx / (n || 1); cz = sz / (n || 1); }
            const faceY = by >= sy1 ? sy1 : by <= sy0 ? sy0 : sy1, ny = by >= sy1 ? 1 : -1;
            const vgap = Math.abs(faceY - by), d = Math.hypot(x - cx, z - cz), dist = Math.hypot(d, vgap);
            if (dist > 6.5 || dist < .1) continue;
            const floorAt = geo.floor?.(cx, cz, faceY) ?? 0;
            if (otherLevel(floorAt, low, deep)) continue;
            if (blockedBefore(spaces, x, by, z, cx, faceY, cz, Math.max(.12, (sy1 - sy0) * .5) + .08)) continue;
            if (sightBlocked(rec.id, x, by, z, cx, faceY, cz, ignoreDirect)) continue;
            walls.push({ s: rec, kind: 'slab', cx, cz, cy: faceY, nx: 0, ny, nz: 0, d: dist, kk: sw.falloff(dist), store: true });
            continue;
          }
          if (!rec.a || !rec.b) continue;
          const a = p2(rec.a), b = p2(rec.b); if (!a || !b) continue;
          const ex = b[0] - a[0], ez = b[1] - a[1], L = Math.hypot(ex, ez); if (L < 1) continue;
          const u = clamp(((x - a[0]) * ex + (z - a[1]) * ez) / (L * L), 0, 1), cx = a[0] + ex * u, cz = a[1] + ez * u, d = Math.hypot(x - cx, z - cz);
          if (d > 6.5 || d < .1) continue;
          let nx = -ez / L, nz = ex / L; if (nx * (x - cx) + nz * (z - cz) < 0) { nx = -nx; nz = -nz; }
          if ((nx * (x - cx) + nz * (z - cz)) / d < .55) continue;
          const y0s = Number.isFinite(rec.y0) ? rec.y0 : -Infinity, y1s = Number.isFinite(rec.y1) ? rec.y1 : Infinity;
          let ty = clamp((height || 0) + (height ? 0 : .85), y0s, y1s);
          if (ty < y0s) ty = y0s; if (ty > y1s) ty = y1s;
          if (!Number.isFinite(ty)) ty = (height || 0) + .85;
          const floorAt = geo.floor?.(cx, cz, ty) ?? 0;
          if (otherLevel(floorAt, low, deep)) continue;
          if (blockedBefore(spaces, x, by, z, cx, ty, cz, (Number.isFinite(rec.thickness) && rec.thickness > 0 ? rec.thickness : .42) * .5 + .08)) continue;
          if (sightBlocked(rec.id, x, by, z, cx, ty, cz, ignoreDirect)) continue;
          walls.push({ s: rec, kind: 'surface', u, L, cx, cz, cy: ty, nx, ny: 0, nz, d, kk: sw.falloff(d), store: true });
        }
      } else {
        for (const w of geo.walls.near(x, z, 7)) {      // (falling masonry does its own damage to walls: lib/towers-crush.js)
          if (w.building?.k === 'tower') continue;      // towers are owned by layers/towers.js, not radial wall candidates
          if (w.off || !w.building || w.kind === 1 || w.kind === 2 || sw.isDirect(w) || sw.isDirect(w.building)) continue; const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], L = Math.hypot(ex, ez); if (L < 1) continue;
          const u = clamp(((x - w.a[0]) * ex + (z - w.a[1]) * ez) / (L * L), 0, 1), cx = w.a[0] + ex * u, cz = w.a[1] + ez * u, d = Math.hypot(x - cx, z - cz); if (d > 6.5 || d < .1) continue;
          let nx = -ez / L, nz = ex / L; if (nx * (x - cx) + nz * (z - cz) < 0) { nx = -nx; nz = -nz; }
          if ((nx * (x - cx) + nz * (z - cz)) / d < .55 || blocked(x, z, cx, cz, w)) continue;
          walls.push({ w, u, L, cx, cz, nx, nz, d });
        }
      }
    }
    walls.sort((a, b) => a.d - b.d); let breached = 0, black = 0; const hit = [];
    const baseId = id || `blast-${++blastSeq}`;
    for (const s of walls) {
      if (hit.some(o => o.nx * s.nx + o.nz * s.nz > .9 && Math.hypot(o.cx - s.cx, o.cz - s.cz) < 4)) continue; hit.push(s);
      const kk = s.store ? s.kk : sw.falloff(s.d);
      if (s.store) {
        const rec = s.s, fallback = s.kind === 'slab' ? 'slab' : 'wall';
        const probe = structuralPower(kk, rec, fallback, sw.power);
        if (breached < 2 && probe > 4200) {
          // plan (no mutation) through the one shockwave core: claims this surface and builds the event
          const plan = shock.structure(sw, rec, { kk, kind: typeof rec.kind === 'string' ? rec.kind : (s.kind === 'slab' ? 'slab' : 'wall'),
            x: s.cx, y: s.cy, z: s.cz, nx: s.nx, ny: s.ny || 0, nz: s.nz }, baseId, fallback);
          if (!plan) continue;
          const delay = .1 + breached * .25; breached++;
          later(delay, () => {
            // structural radial power is legacy 70000 * kk^2, scaled by explicit material; one commit per surface
            const res = shock.deliverStructure(plan.event);
            if (damageApplied(res)) stats.walls++;
          }, true);
        } else if (black < 3 && s.kind === 'surface' && s.s.kind !== 'roof' && typeof s.s.kind !== 'number') {
          const L = s.L || 2, wide = Math.min(L, 1.8 + 3.4 * kk), tall = 1.4 + 2.8 * kk, a = clamp((s.u || 0) * L, wide / 2, Math.max(wide / 2, L - wide / 2)) / (L || 1);
          const pa = p2(s.s.a), pb = p2(s.s.b);
          if (pa && pb) scar(lerp(pa[0], pb[0], a) + s.nx * .05, s.cy || tall * .4, lerp(pa[1], pb[1], a) + s.nz * .05, Math.atan2(s.nx, s.nz), wide, tall);
          black++;
        }
      } else if (ctx.breach?.covers(s.w)) { const momentum = 70000 * kk * kk; if (breached < 2 && momentum > 4200 && sw.claim('legacy-wall', s.w)) { later(.1 + breached * .25, () => { ctx.breach.hit({ wall: s.w, x: s.cx, z: s.cz, nx: s.nx, nz: s.nz, speed: momentum / 1500, mass: 1500, vehicle: null }); stats.walls++; }, true); breached++; } }
      else if (black < 3 && s.w.building.k !== 'roof') { const wide = Math.min(s.L, 1.8 + 3.4 * kk), tall = 1.4 + 2.8 * kk, a = clamp(s.u * s.L, wide / 2, s.L - wide / 2) / s.L;
        scar(lerp(s.w.a[0], s.w.b[0], a) + s.nx * .05, tall * .4, lerp(s.w.a[1], s.w.b[1], a) + s.nz * .05, Math.atan2(s.nx, s.nz), wide, tall); black++; }
    }
    // glass panes: hand the same wave to the pane system (it dedupes per pane and level)
    // soot on whatever is drawn round the blast
    if (!quiet) skin.add({ x, y: by, z, r: 2.4 + 1.2 * Math.min(2, power) });
    if (!quiet) ctx.panes?.blast({ x, y: by, z, radius: RADIUS, power, low, deep, id: baseId });
    if (quiet) { stats.ms = performance.now() - t0; return true; }      // a blow without an explosion (falling masonry): no fire, no flash
    // burning fuel thrown about, the mark on the road, the ring and the flash
    if (height < 3 && !deep) scorch(x, z, 6.5);
    for (let i = 0, n = deep ? 0 : 1 + (R() < .5 ? 1 : 0); i < n; i++) { const a = R() * 6.28, r = .8 + R() * 2.4, fx_ = x + Math.cos(a) * r, fz = z + Math.sin(a) * r; if (!geo.inBuilding(fx_, fz) && !blocked(x, z, fx_, fz)) later(.2 + i * .3, () => light({ kind: 'fuel', x: fx_, z: fz, y: .1, r: .5 + R() * .45, fuel: 14 + R() * 12 }, 1, inc)); }
    boom.burst(x, z, { height: deep && source ? low + (source.t?.h ?? 1.6) * .5 : height, power, deep }); if (height < 3 && !deep && !geo.inBuilding(x, z)) boom.smoulder(x, z, 14);
    scheduleWatch();
    const see = Math.hypot(camera.position.x - x, camera.position.z - z);
    if (Number.isFinite(see) && see < 45) triggerFlash(.7 * (1 - see / 45));
    stats.ms = performance.now() - t0; return true;
  }

  // a black wound on a wall that does not open: (x, y, z) its middle, yaw the way it faces
  const scar = (x, y, z, yaw, w, h) => { skin.add({ x, y, z, r: clamp(Math.max(w, h) * .75, .8, 3.6) }); };

  // marks on a wall that is no longer there
  const unscar = gone => skin.unscar(gone);
  // Molotov: a pool of burning fuel where the bottle breaks, splashes around it, and what stands close catches
  function molotov(x, z, { floor = 0, deep = false, vehicle = null, power = 1 } = {}) {
    const t0 = performance.now(), inc = incident(); inc.cars = 2; stats.molotovs = (stats.molotovs || 0) + 1;
    if (Math.hypot(x - ctx.focus.x, z - ctx.focus.z) >= 260) return true;
    // make room if the fire budget is full: the oldest fuel fire goes out
    const clearFuel = () => {
      while (fires.length >= FIRES[q()]) {
        let best = -1, old = Infinity;
        fires.forEach((f, i) => { const score = (f.kind === 'fuel' ? 0 : 1000) + f.t; if (score < old) { old = score; best = i; } });
        if (best < 0) return false;
        const f = fires[best]; if (f.obj) lit.delete(f.obj); fires.splice(best, 1);
      }
      return true;
    };
    if (!clearFuel()) return false;
    light({ kind: 'fuel', x, z, y: floor, r: 1.2 * power, fuel: 24 + R() * 7 }, 0, inc);
    const splashes = 2 + (R() < .6 ? 1 : 0);
    for (let i = 0; i < splashes; i++) {
      const a = R() * 6.28, d = .8 + R() * 1.5, sx = x + Math.cos(a) * d, sz = z + Math.sin(a) * d;
      if (!geo.inBuilding(x, z) && blocked(x, z, sx, sz)) continue;
      if (fires.length >= FIRES[q()] && !clearFuel()) break;
      light({ kind: 'fuel', x: sx, z: sz, y: floor, r: .4 + R() * .32, fuel: 10 + R() * 10 }, 1, inc);
    }
    // what is right at the impact catches at once rather than waiting for the heat
    if (ctx.props?.near) { ctx.props.near(x, z, 2.4, props); for (const o of props) if (FLAM[o.type] && o.state < 3 && !lit.has(o) && !spent.has(o) && R() < .55) lightProp(o, 1, inc); }
    for (const p of geo.posts.near(x, z, 2.1)) if (p.tree && !p.off && !lit.has(p) && !spent.has(p) && R() < .5) lightTree(p, 1, inc);
    ctx.movers.near(x, z, 2.6, around);
    for (const m of around) { if (m.kind !== 'car') continue; const o = vehicleOf(m); if (!o || o.burnt) continue; const d = Math.hypot(m.x - x, m.z - z); if (d < 2.3 || o === vehicle) { const v = o.slot ? ctx.traffic?.wake(o) : o; if (v && !v.t.two) fireCar(v, o === vehicle ? 3.2 + R() * 1.5 : 5 + R() * 3, 1, inc); } }
    if (vehicle && vehicle.t && !vehicle.t.two && !vehicle.burnt) { const v = vehicle.slot ? ctx.traffic?.wake(vehicle) : vehicle; if (v && v.fire === undefined) fireCar(v, 3.2 + R() * 1.6, 1, inc); }
    if (floor < 3 && !deep && !geo.inBuilding(x, z) && geo.floor) scorch(x, z, 4.2);
    ctx.people?.panic?.(x, z, 14, 4);
    stats.ms = performance.now() - t0; return true;
  }
  ctx.fire = { unscar, scar, blast, molotov, light, lightTree, lightProp, fireCar, scorch, fires, stats, particles: P, effects: boom, overlays: { veil, red }, get burning() { return fires.length; } };

  // ---- heat: what stands near a fire warms up, and catches when warm enough
  const trees = new Set(), props = [];
  function warm(key, amount, need) { const v = (heat.get(key) || 0) + amount; if (v >= need) return true; heat.set(key, v); return false; }
  function spread() {
    const sources = fires.filter(f => f.I > .45 && f.gen < GEN);
    for (const v of fx.burning) if (v.fire > 2.5) sources.push({ x: v.x, z: v.z, r: 1.3, I: clamp(v.fire / 5, 0, 1), gen: v.chain || 0, inc: v.incident ||= incident(), car: v });
    for (const v of fx.wrecks) if (v.smoulder > 27) sources.push({ x: v.x, z: v.z, r: 1.4, I: (v.smoulder - 26) / 19, gen: v.chain || 0, inc: v.incident ||= incident(), car: v });
    const touched = new Set();
    for (const s of sources) {
      if (s.inc.left <= 0) continue;
      const rain = rainAt(s.x, s.z), need = 3.2 * (1 + 3 * rain + .7 * damp()), reach = s.r + 2.4, wind = .9;      // the wind blows towards the south-east (layers/weather.js)
      const heatOf = (x, z, size) => { const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz), edge = Math.max(0, d - s.r - size - (d ? (dx * .72 + dz * .69) / d * wind : 0)); return d < reach + size + wind && edge < 2.2 && !blocked(s.x, s.z, x, z) ? .5 * s.I / (1 + edge * 1.2) : 0; };
      trees.clear(); for (const p of geo.posts.near(s.x, s.z, reach + 3)) if (p.tree && !p.off && !lit.has(p) && !spent.has(p)) trees.add(p);
      for (const p of trees) { const h = heatOf(p.x, p.z, 1.4) * .8; if (h) { touched.add(p); if (warm(p, h, need)) lightTree(p, s.gen + 1, s.inc); } }
      if (ctx.props?.near) { ctx.props.near(s.x, s.z, reach + 1, props); for (const o of props) { const flam = FLAM[o.type]; if (!flam || o.burnt || o.state >= 3 || lit.has(o) || spent.has(o)) continue; const h = heatOf(o.x, o.z, .3) * flam; if (h) { touched.add(o); if (warm(o, h, need)) lightProp(o, s.gen + 1, s.inc); } } }
      ctx.movers.near(s.x, s.z, reach + 3, around);
      for (const m of around) { if (m.kind !== 'car') continue; const o = vehicleOf(m); if (!o || o === s.car || o.burnt || o.fire !== undefined) continue; const h = heatOf(m.x, m.z, (m.hl + m.hw) / 2); if (h) { touched.add(o); if (warm(o, h, need * 1.8)) { heat.delete(o); fireCar(o, 6 + R() * 4, (s.car?.chain || 0) + 1, s.inc); } } }
    }
    for (const [key, v] of heat) if (!touched.has(key)) v > .15 ? heat.set(key, v * .8) : heat.delete(key);      // cooling off
  }

  // ---- drawing the flames
  const acc = (f, key, rate, dt) => { f[key] += rate * dt; const n = Math.floor(f[key]); f[key] -= n; return n; };
  function emit(f, dt, scale) {
    const rain = rainAt(f.x, f.z), w = f.I * (.45 + f.r * .5), tree = f.kind === 'tree', o = f.kind === 'prop' ? f.obj : f, x = o.x, z = o.z;
    for (let n = acc(f, 'fl', 34 * w * scale * (tree ? 1.5 : 1), dt); n > 0; n--) {
      let a = R() * 6.28, d = Math.sqrt(R()) * f.r, y = f.y * R(), size = .28 + Math.min(f.r, 1.6) * .27;
      // a crown burns on the outside, where it can be seen: flames on a shell round the leaves, a few up the trunk
      if (tree) { if (R() < .16) { d = R() * .2; y = .4 + R() * f.y * .7; size = .4; } else { const h = R() * 1.7 - .7; d = f.r * 1.3 * Math.sqrt(Math.max(.15, 1 - h * h * .8)) * (.8 + R() * .3); y = f.y + h * f.r * 1.15; size = .75; } }
      P.add(FLAME, x + Math.cos(a) * d, y + .1, z + Math.sin(a) * d, (R() - .5) * .5, .9 + R() * 1.3 + (tree ? .4 : 0), (R() - .5) * .5, size * (.7 + R() * .6) * (.55 + .45 * f.I), .42 + R() * .42, 0, .95);
    }
    for (let n = acc(f, 'sm', (2.6 + 2 * f.r) * f.I * scale * (1 + rain), dt); n > 0; n--) P.add(SMOKE, x + (R() - .5) * f.r, f.y + f.r * .5 + R() * .4, z + (R() - .5) * f.r, .45 + (R() - .5) * .5, .9 + R() * .8, .42 + (R() - .5) * .5, .25 + f.r * .28, 2.6 + R() * 2.4, rain > .2 ? 0x9b9894 : 0x3b3531, .55, 3.1);
    for (let n = acc(f, 'em', 9 * w * scale * (1 - rain), dt); n > 0; n--) P.add(EMBER, x + (R() - .5) * f.r, f.y + R() * .6, z + (R() - .5) * f.r, (R() - .5) * 1.2, .8 + R() * 2.2, (R() - .5) * 1.2, .012 + R() * .022, 1 + R() * 2.2);
  }

  // shaders are made ready during the boot, spread over time (the shared queue already draws one at a time), so that
  // the first explosion does not stall a frame and bootDone waits for all of them
  const cold = () => [marks, P.m, fx.p.m, ...boom.meshes(), ...fx.loose.map(k => k.m)];
  cold().forEach((o, i) => deferBoot(ctx, 900 + i * 120, () => prewarm(ctx, o)));
  let tick = 0, panicT = 0, drawn = [];
  const byDist = (a, b) => a.d - b.d;
  return dt => {
    if (!Number.isFinite(dt) || dt < 0) dt = 0;
    const t0 = performance.now(); clock += dt;
    // the consequences of a blast, a few each frame
    if (tasks.length) { let n = 10, heavy = 1; for (let i = 0; i < tasks.length && n > 0; i++) { const t = tasks[i]; if (t.at > clock || t.heavy && !heavy) continue; if (t.heavy) heavy--; n--; tasks.splice(i--, 1); t.f(); } }
    // fires grow, burn and die
    for (let i = fires.length - 1; i >= 0; i--) {
      const f = fires[i], rain = rainAt(f.x, f.z); f.t += dt * (1 + 1.8 * rain);
      f.I = Math.min(1, (f.I > 0 ? f.t : .3) / 3, Math.max(0, (f.fuel - f.t) / 6)) * (1 - .6 * rain); if (f.t < .3) f.I = .1;
      if (f.t >= f.fuel) { burnOut(f); fires.splice(i, 1); continue; }
      // what has been carried away takes the fire with it
      if (f.kind === 'prop') { f.x = f.obj.x; f.z = f.obj.z; if (f.obj.state >= 3) { fires.splice(i, 1); lit.delete(f.obj); continue; } }
      if (f.kind === 'tree' && ctx.felling?.state.get(f.obj)?.level === 3) { f.kind = 'fuel'; f.y = .4; lit.delete(f.obj); spent.add(f.obj); f.obj = null; }      // it came down
    }
    if ((tick += dt) >= .5) { tick = 0; spread(); }
    const cam = camera.position, walk = ctx.mode === 'walk';
    drawn.length = 0; let weight = 0; for (const f of fires) { f.d = Math.hypot(f.x - cam.x, f.z - cam.z); if (f.d < 170) { drawn.push(f); weight += .45 + f.r * .5; } }
    const scale = Math.min(1, FLAMES[q()] / (weight || 1)); for (const f of drawn) emit(f, dt, scale * (f.d > 90 ? .4 : 1));
    boom.update(dt); P.update(dt, ctx.focus, geo.roadFloor);
    skin.update(dt);
    // night: the nearest fires light the street
    if (ctx.lights) {
      drawn.sort(byDist); boom.fires(drawn); const n = Math.min(drawn.length, [2, 3, 4][q()]);
      for (let i = 0; i < 4; i++) { if (i >= n) { if (glows[i]) glows[i].on = false; continue; } const f = drawn[i], l = glows[i] ||= ctx.lights.add({ x: f.x, y: 1.6, z: f.z, color: '#ff8a2e', intensity: 1, radius: 12, night: true }); l.on = !ctx.near?.on; l.x = f.x; l.z = f.z; l.radius = 7 + f.r * 4; l.intensity = f.I * (1 + .25 * Math.sin(clock * 17 + f.phase) + .15 * Math.sin(clock * 41 + f.phase * 3));
        if (ctx.near?.on) { const h = l.near ||= ctx.near.light({ color: '#ff8a2e', reach: 14, power: 5 }); h.x = f.x + Math.sin(clock * 9 + f.phase) * .15; h.y = 1.3 + (f.y || 0) + (geo.roadFloor?.(f.x, f.z) || 0); h.z = f.z + Math.cos(clock * 7 + f.phase) * .15; h.reach = 9 + f.r * 4; ctx.near.show(h, l.intensity); } }
    }
    // people keep away; the player who stands in it gets burnt and pushed out
    if ((panicT += dt) > .7) { panicT = 0; for (const f of fires) if (f.I > .3) ctx.people?.panic?.(f.x, f.z, f.r + 6, 3); for (const v of fx.burning) ctx.people?.panic?.(v.x, v.z, 8, 3); }
    if (walk && !indoors()) {
      const p = ctx.player, burn = (x, z, r, I) => { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d >= r || I < .25) return; body.hit(.28 * I * dt, 0, 0, 0); body.shake = Math.max(body.shake, .12); if (!ctx.driver && d > .01) { body.vx += dx / d * 14 * dt; body.vz += dz / d * 14 * dt; } };
      for (const f of fires) burn(f.x, f.z, (f.kind === 'tree' ? .5 : f.r) + .55, f.I);
      for (const v of fx.burning) burn(v.x, v.z, 2.3, clamp(v.fire / 3, 0, 1)); for (const v of fx.wrecks) if (v.smoulder > 28) burn(v.x, v.z, 2.3, 1);
      if (!ctx.driver && Math.hypot(body.vx, body.vz) > .2) { const [x, z] = geo.move(p.x, p.z, body.vx * dt, body.vz * dt, .32, (p.lift || 0) + .4), y = camera.position.y; camera.position.x += x - p.x; camera.position.z += z - p.z; const lift = p.lift; ctx.placePlayer(x, z, p.yaw); p.x = x; p.z = z; p.lift = lift; camera.position.y = y; }
    }
    { const k = Math.exp(-5 * dt); body.vx *= k; body.vz *= k; }
    if (clock - body.last > 4 && body.health < 1) body.health = Math.min(1, body.health + dt * .07);
    if (body.shake > .01 && walk && !ctx.driver?.kind) { const a = body.shake * .03; camera.rotation.z += Math.sin(clock * 47) * a; camera.rotation.x += Math.sin(clock * 39) * a * .7; }
    body.shake = Number.isFinite(body.shake) ? body.shake * Math.exp(-4 * dt) : 0;
    syncOverlays(nowMs());
    scheduleWatch();
    stats.frame = Math.max((stats.frame || 0) * .99, performance.now() - t0);
  };
}
