// Street players around Piazza Maggiore: an accordion, a violin, and a guitar with a cajon, each with a little audience,
// an open case for coins and music that comes from where they stand (lib/busker-music.js). Only the nearest is heard.
import * as THREE from 'three';
import { render, TUNES } from '../lib/busker-music.js';
import { BUSKERS as SPOTS } from '../lib/busker-spots.js';
import { registerProp } from '../lib/indoor.js';
import { merge } from '../lib/merge.js';
import { POSE, K } from '../lib/people-pose.js';

const NEAR = 80, FAR = 105, REACH = 32;
// ---- instruments, in the frame of the player: +x to their right, -z in front of them, metres for a person of average height
const paint = (g, color) => { const n = g.index ? g.toNonIndexed() : g, c = new THREE.Color(color), a = new Float32Array(n.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i); n.setAttribute('color', new THREE.BufferAttribute(a, 3)); return n; };
const box = (w, h, d, x, y, z, color, rz = 0) => paint(new THREE.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), color);
const disc = (r, d, x, y, z, color) => paint(new THREE.CylinderGeometry(r, r, d, 18).rotateX(Math.PI / 2).translate(x, y, z), color);
const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
const solid = parts => { const m = new THREE.Mesh(merge(parts), mat); m.castShadow = false; m.receiveShadow = true; return m; };

function accordion() {
  const g = new THREE.Group(), end = side => solid([box(.085, .36, .19, 0, 0, 0, '#8a1f24'), box(.012, .3, .15, side * .048, 0, 0, '#e9e2d2'), ...Array.from({ length: 7 }, (_, i) => box(.014, .02, .03, side * .056, -.12 + i * .04, -.045, i % 3 === 1 ? '#17171a' : '#f8f4ea'))]);
  const left = end(-1), right = end(1), folds = solid(Array.from({ length: 9 }, (_, i) => box(.014, i % 2 ? .33 : .29, i % 2 ? .17 : .14, (i - 4) * .0278, 0, 0, i % 2 ? '#1c1a1d' : '#4a4448')));
  g.add(left, folds, right); g.position.set(0, 1.14, -.27);
  return { object: g, down: .19, play(t, beat) { const w = .2 + .07 * Math.sin(t / beat * Math.PI / 3); folds.scale.x = w / .24; left.position.x = -w / 2 - .035; right.position.x = w / 2 + .035; } };
}
function guitar() {
  const g = new THREE.Group(), a = .42, c = Math.cos(a), s = Math.sin(a), along = d => [-c * d, s * d];
  const parts = [disc(.17, .09, .06, 0, 0, '#b9772f'), disc(.13, .09, -.07, .06, 0, '#b9772f'), disc(.052, .094, -.03, .035, -.002, '#2a1a10'), box(.09, .03, .1, .11, -.03, -.005, '#3a2415', -a)];
  { const [x, y] = along(.38); parts.push(box(.42, .055, .04, x, y + .035, -.03, '#5a3a20', -a)); const [hx, hy] = along(.63); parts.push(box(.11, .085, .035, hx, hy + .035, -.03, '#2e1d10', -a)); }
  for (let i = 0; i < 4; i++) { const [x, y] = along(.24); parts.push(box(.66, .003, .003, x, y + .012 + i * .012, -.056, '#d8d8d0', -a)); }
  g.add(solid(parts)); g.position.set(.07, 1.02, -.24);
  return { object: g, down: .2, play() {} };
}
function violin() {
  const g = new THREE.Group(), fiddle = new THREE.Group();
  fiddle.add(solid([box(.13, .045, .2, 0, 0, 0, '#8c3f18'), box(.17, .044, .11, 0, 0, .085, '#8c3f18'), box(.15, .044, .08, 0, 0, -.08, '#8c3f18'), box(.03, .02, .22, 0, .035, -.2, '#1a1210'), box(.05, .04, .06, 0, .02, -.33, '#5a2a10'), box(.07, .012, .05, -.03, .03, .13, '#1a1210')]));
  fiddle.position.set(-.13, 1.45, -.2); fiddle.rotation.set(0, .5, 0);
  const bow = new THREE.Group(); bow.add(solid([box(.62, .012, .012, 0, 0, 0, '#4a2a18'), box(.6, .006, .006, 0, -.022, 0, '#efe8d8'), box(.05, .03, .016, .27, -.012, 0, '#141414')])); bow.position.set(0, 1.49, -.26); bow.rotation.set(0, -1.05, .12);
  g.add(fiddle, bow);
  return { object: g, down: -1.4, play(t, beat) { const u = Math.sin(t / beat * Math.PI / 2); bow.position.set(-.02 + .09 * u * .5, 1.49, -.26 + .09 * u * .87); } };
}
function cajon() {
  const g = solid([box(.32, .44, .3, 0, .22, 0, '#b98a52'), box(.3, .42, .012, 0, .22, -.156, '#8a5a30'), disc(.06, .01, 0, .24, .156, '#2a1a10'), box(.34, .02, .32, 0, .45, 0, '#1d1d20')]);
  const o = new THREE.Group(); o.add(g); return { object: o, down: 0, play() {} };
}
const MAKE = { accordion, guitar, violin, cajon };

// ---- the way they hold them
const pose = (from, o) => { const p = new Float32Array(from); for (const k in o) p[K[k]] = o[k]; return p; };
const HOLD = {
  accordion: pose(POSE.stand, { aLp: .3, aRp: .3, aLo: .2, aRo: .2, aLe: 1.45, aRe: 1.45, aLt: -.25, aRt: .25, swL: 0, swR: 0, nod: .08 }),
  violin: pose(POSE.stand, { aLp: 1.05, aLo: .35, aLe: 1.55, aLt: -.15, aRp: .85, aRo: .35, aRe: 1.75, aRt: .75, swL: 0, swR: 0, nod: .2, turn: -.25 }),
  guitar: pose(POSE.stand, { aRp: .28, aRo: .24, aRe: 1.3, aRt: .7, aLp: .42, aLo: .5, aLe: 1.45, aLt: .1, swL: 0, swR: 0, nod: .25 }),
  cajon: pose(POSE.sit, { aLp: .55, aRp: .55, aLe: .9, aRe: .9, aLo: .14, aRo: .14, pitch: .22, nod: .12 }),
};
function move(p, kind, t, beat) {
  const P = p.pose0, q = p.base, b = t / beat; q.set(P);
  if (kind === 'accordion') { const w = Math.sin(b * Math.PI / 3); q[K.aLo] += .16 * w; q[K.aRo] += .16 * w; q[K.shift] = .04 * Math.sin(b * Math.PI / 3 + 1); q[K.roll] = .035 * Math.sin(b * Math.PI / 3); }
  else if (kind === 'violin') { q[K.aRe] += .45 * Math.sin(b * Math.PI / 2); q[K.roll] = .05 * Math.sin(b * Math.PI / 4); q[K.pitch] = .05 * Math.sin(b * Math.PI / 8); }
  else if (kind === 'guitar') { q[K.aRe] += .22 * Math.sin(b * Math.PI * 2); q[K.drop] = .02 * Math.abs(Math.sin(b * Math.PI)); q[K.turn] = .12 * Math.sin(b * Math.PI / 8); }
  else { const h = b % 2; q[K.aRe] += h < 1 ? .5 * Math.sin(h * Math.PI) : 0; q[K.aLe] += h >= 1 ? .5 * Math.sin((h - 1) * Math.PI) : 0; q[K.nod] += .08 * Math.abs(Math.sin(b * Math.PI)); }
}

export async function add(ctx) {
  const { scene, geo, camera } = ctx;
  await Promise.all(SPOTS.map(s => ctx.tiles.ensure(s.x, s.z, 80).catch(() => {})));
  const zones = [];
  const spots = SPOTS.map((def, i) => {
    let { x, z } = def; if (!geo.free(x, z, 2)) [x, z] = geo.nearestFree(x, z, 2);
    const fx = -Math.sin(def.yaw), fz = -Math.cos(def.yaw), rx = -fz, rz = fx;
    // players and audience stay null until fill(): the spread must not leave the spot's list of names in their place
    const s = { ...def, players: null, audience: null, i, x, z, at: (f, r) => [x + fx * f + rx * r, z + fz * f + rz * r], folk: null, buffer: null, src: null, coins: 0, clap: 0 };
    zones.push([x, z], s.at(2.5, 0)); (geo.navPosts ||= []).push({ x: s.at(1.4, 0)[0], z: s.at(1.4, 0)[1], r: 2.6 });
    // the open case with its coins, and a small battery amplifier: loose things like any other
    const gear = (parts, f, r, mass, turn = 0) => { const g = new THREE.Group(), m = solid(parts); g.add(m); const [px, pz] = s.at(f, r); g.position.set(px, 0, pz); g.rotation.y = def.yaw + turn; scene.add(g); registerProp(ctx, g, { mass }); return g; };
    const coins = Array.from({ length: 14 }, (_, k) => disc(.018, .006, 0, 0, 0, k % 3 ? '#c9a34a' : '#c8ccd0').rotateX(Math.PI / 2).translate(((k * 37) % 19 - 9) * .03, .035, ((k * 23) % 11 - 5) * .022));
    s.case = gear([box(.72, .025, .34, 0, .013, 0, '#1b1b1f'), box(.68, .006, .3, 0, .029, 0, '#7a1f2c'), box(.74, .06, .025, 0, .03, -.17, '#1b1b1f'), box(.74, .06, .025, 0, .03, .17, '#1b1b1f'), box(.025, .06, .34, -.36, .03, 0, '#1b1b1f'), box(.025, .06, .34, .36, .03, 0, '#1b1b1f'), ...coins], 1.15, -.1, 4);
    gear([box(.34, .34, .22, 0, .17, 0, '#26262a'), box(.28, .22, .012, 0, .15, -.114, '#4c4c52'), box(.28, .03, .012, 0, .3, -.114, '#c4a05a')], .7, -.95, 9, -.3);
    return s;
  });
  ctx.buskers = { spots, zones };

  // ---- players and listeners, only while the walker is around
  const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
  const clapPose = pose(POSE.stand, { aLp: .75, aRp: .75, aLe: 1.45, aRe: 1.45, aLt: -.55, aRt: .55, swL: 0, swR: 0 });
  function fill(s) {
    s.folk = [];
    s.players = SPOTS[s.i].players.map((kind, k) => {
      const [x, z] = s.at(0, kind === 'cajon' ? -1.15 : 0), a = ctx.people?.spawn?.({ x, z, yaw: s.yaw, seed: .23 + s.i * 1.9 + k * .7, age: 1 }); if (!a) return null;
      const p = a.person; p.pose0 = HOLD[kind]; p.base = p.idle = new Float32Array(p.pose0); p.lockPose = true; p.blend = 14; p.wantYaw = s.yaw; s.folk.push(a);
      const inst = MAKE[kind](); scene.add(inst.object); inst.rest = inst.object.position.clone(); return { a, kind, inst };
    }).filter(Boolean);
    s.audience = [];
    const q = ctx.quality > 1 ? 1 : ctx.quality ? .65 : .4, n = Math.round(7 * q);
    for (let k = 0; k < n; k++) {
      const ang = -1.05 + 2.1 * k / Math.max(1, n - 1), r = 3 + (k * 7 % 3) * .45, [x, z] = s.at(Math.cos(ang) * r, Math.sin(ang) * r); if (!geo.free(x, z, .3)) continue;
      const a = ctx.people?.spawn?.({ x, z, yaw: yawTo(x, z, s.x, s.z), seed: 2.9 + s.i * 3.1 + k * .53 }); if (!a) continue;
      a.setPose(['stand', 'crossed', 'pockets', 'behind', 'hipL'][(k + s.i) % 5]); s.folk.push(a); s.audience.push({ a, t: Math.random() * 6 });
    }
  }
  function empty(s) { for (const a of s.folk || []) a.remove(); for (const m of s.players || []) { scene.remove(m.inst.object); m.inst.object.traverse(o => o.geometry?.dispose()); } s.folk = s.players = s.audience = null; }

  // ---- sound: one looping buffer for each spot, rendered when first needed
  function sound(s, on, level) {
    const A = ctx.audio, ac = A?.context; if (!ac || ac.state !== 'running') return;
    if (on && !s.buffer && !s.rendering) { s.rendering = true; render(ac, s.tune).then(b => { s.buffer = b; s.rendering = false; }); }
    if (on && s.buffer && !s.src) {
      s.src = ac.createBufferSource(); s.src.buffer = s.buffer; s.gain = ac.createGain(); s.gain.gain.value = 0; s.pan = ac.createStereoPanner();
      s.src.connect(s.gain).connect(s.pan).connect(A.bus?.('music') || A.output); s.from = ac.currentTime; s.src.onended = () => { s.src = s.buffer = null; s.gain.disconnect(); }; s.src.start();      // at the end of a piece, another
    }
    if (!s.src) return;
    if (!on) { const { src, gain } = s; s.src = s.buffer = null; gain.gain.setTargetAtTime(0, ac.currentTime, .2); src.stop(ac.currentTime + 1); src.onended = () => gain.disconnect(); return; }
    s.gain.gain.setTargetAtTime(level * (ctx.audioMix?.now().venue ?? 1), ac.currentTime, .35);
    const P = ctx.player, dx = s.x - camera.position.x, dz = s.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
    s.pan.pan.setTargetAtTime(Math.max(-1, Math.min(1, (dx * Math.cos(P.yaw) - dz * Math.sin(P.yaw)) / d)) * .8, ac.currentTime, .1);
  }

  // ---- a coin in the case
  const act = { label: '', dist: 0, run: () => {} };
  ctx.actions.push(() => {
    if (ctx.mode !== 'walk' || ctx.driver) return null;
    for (const s of spots) { if (!s.players?.length) continue; const [x, z] = s.at(1.15, -.1), d = Math.hypot(ctx.player.x - x, ctx.player.z - z); if (d > 1.7) continue;
      act.label = `Lascia una moneta · ${s.name}`; act.dist = d; act.run = () => { s.coins++; s.clap = 3; ctx.tobacco?.say?.('«Grazie!» Il pubblico applaude.'); ctx.audio?.play?.('coin', .8); }; return act; }
    return null;
  });

  let slow = 0, clock = 0, loud = null;
  return dt => {
    clock += dt;
    const cam = camera.position, h = ((ctx.time % 24) + 24) % 24, open = h > 9.3 && h < 23.5;
    if ((slow -= dt) <= 0) {
      slow = .3; loud = null; let best = REACH;
      for (const s of spots) {
        s.d = Math.hypot(s.x - cam.x, s.z - cam.z);
        if (!s.folk && open && s.d < NEAR) fill(s); else if (s.folk && (!open || s.d > FAR)) empty(s);
        if (s.players?.length && s.d < best && !playersDown(s)) { best = s.d; loud = s; }
      }
      for (const s of spots) {
        const near = Math.max(0, 1 - Math.hypot(s.d, cam.y - 1.7) / REACH);
        if (s === loud && open) ctx.audioMix?.venue('busker', near * near * .85);
        sound(s, open && !!s.players?.length && s.d < REACH + 12, s === loud ? near * near * .85 : 0);
      }
    }
    const ac = ctx.audio?.context;
    for (const s of spots) {
      if (!s.folk) continue;
      const beat = 60 / TUNES[s.tune].bpm, t = s.src ? ac.currentTime - s.from : clock;
      for (const m of s.players || []) {
        const p = m.a?.person, o = m.inst.object; if (!p?.on) { o.visible = false; continue; }
        // somebody knocked down or running away puts the instrument down where they were playing
        if (p.home) { const [x, z] = s.at(.2, m.kind === 'cajon' ? -1.15 : .7); o.position.set(x, m.inst.down, z); o.rotation.y = s.yaw; o.visible = true; continue; }
        const k = p.scale || 1; o.visible = true; o.scale.setScalar(k); o.rotation.y = p.yaw;
        const r = m.inst.rest, c = Math.cos(p.yaw), sn = Math.sin(p.yaw), sway = m.kind === 'cajon' ? 0 : p.y;
        o.position.set(p.x + (r.x * c + r.z * sn) * k, r.y * k + sway, p.z + (-r.x * sn + r.z * c) * k);
        if (s.d < 45) { move(p, m.kind, t, beat); p.idle = p.base; m.inst.play(t, beat); }
      }
      s.clap = Math.max(0, s.clap - dt);
      for (const l of s.audience || []) {
        const p = l.a.person; if (!p?.on || p.home || p.state !== 'script') continue;
        if (s.clap > 0) { p.base = clapPose; p.base[K.aLt] = -.55 + .18 * Math.sin(clock * 16 + p.id); p.base[K.aRt] = .55 - .18 * Math.sin(clock * 16 + p.id); continue; }
        if (p.base === clapPose) l.t = 0;
        if ((l.t -= dt) > 0) continue; l.t = 4 + Math.random() * 7;
        const r = Math.random(); p.base = r < .1 ? POSE.photo : r < .3 ? POSE.crossed : r < .45 ? POSE.pockets : r < .55 ? clapPose : r < .65 ? POSE.behind : POSE.stand; p.gest = r > .8 ? 2 : 0; if (p.base === clapPose) l.t = 1.4;
      }
    }
  };
  function playersDown(s) { return (s.players || []).every(m => !m.a?.person?.on || m.a.person.home); }
}
