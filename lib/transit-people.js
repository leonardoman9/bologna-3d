// Passengers: simple instanced figures, or the people layer's own characters when it is there and has room.
import * as THREE from 'three';
import { Pool, person, personMaterial } from './transit-models.js';
const TOPS = ['#7a2f2b', '#2f4a6b', '#c9b48f', '#3c5a45', '#54555c', '#a8763a', '#8b8f96', '#5a3f5f', '#d8d0c0', '#23262c', '#b4583f', '#3f6f78'].map(c => new THREE.Color(c));
const rnd = n => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
class Crowd {                                // Pool plus shirt colour and walking data for each person
  constructor(scene, geo, mat, max) { this.p = new Pool(scene, geo, mat, max); const m = this.p.m; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); m.instanceColor.setUsage(THREE.DynamicDrawUsage); this.A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.A.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('iA', this.A); }
  put(x, y, z, yaw, seed, phase, amp, inside) { const s = .93 + rnd(seed) * .14, i = this.p.put(x, y, z, yaw, s, s, s); if (i < 0) return; const c = TOPS[Math.floor(rnd(seed + 3) * TOPS.length)], a = this.p.m.instanceColor.array, b = this.A.array; a[i*3] = c.r; a[i*3+1] = c.g; a[i*3+2] = c.b; b[i*4] = phase; b[i*4+1] = amp; b[i*4+2] = seed % 97; b[i*4+3] = inside; }
  begin() { this.p.begin(); }
  end() { this.p.end(); if (this.p.n) { const c = this.p.m.instanceColor, a = this.A, n = this.p.n; c.clearUpdateRanges(); c.addUpdateRange(0, n * 3); c.needsUpdate = true; a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
}
let SEED = 11;
export class People {
  constructor(ctx, net) {
    this.ctx = ctx; this.net = net; const mat = personMaterial(ctx), n = ctx.quality < 2 ? 90 : 220; this.stand = new Crowd(ctx.scene, person(), mat, n * 2); this.sit = new Crowd(ctx.scene, person(true), mat, n); this.max = n; this.list = []; this.free = []; this.active = new Map(); this.t = 0;
    ctx.bus?.on('impact', e => { if (e.deep) return;      // (below the street: not up here)
      for (const f of this.list) { const dx = f.x - e.x, dz = f.z - e.z, d = Math.hypot(dx, dz); if (d < e.r + 5) this.go(f, f.x + dx/(d||1)*9, f.z + dz/(d||1)*9, 3.4, 'leave'); } });
  }
  add(x, z, yaw) {
    if (this.list.length >= this.max) return null; const f = this.free.pop() || { m: { x: 0, z: 0, yaw: 0, hw: .25, hl: .25, vx: 0, vz: 0, kind: 'ped', ref: null } }; SEED = (SEED * 16807) % 2147483647;
    f.x = x; f.z = z; f.yaw = yaw; f.seed = SEED % 9973; f.ph = rnd(f.seed) * 6; f.sp = 0; f.v = 0; f.tx = x; f.tz = z; f.st = null; f.slot = -1; f.age = 0; f.job = 'wait'; f.then = null; f.y = 0; f.busy = false; f.h = this.ctx.people?.spawn?.({ x, z, yaw, seed: .13 + rnd(f.seed) * .86 }) || null; if (!f.h && this.ctx.people) { this.free.push(f); return null; }      // no plain figures, which nothing could touch
    f.m.x = x; f.m.z = z; f.m.vx = f.m.vz = 0; f.m.ref = f; if (!f.h) this.ctx.movers?.add(f.m); this.list.push(f); return f;
  }
  drop(f) { const i = this.list.indexOf(f); if (i < 0) return; this.list[i] = this.list[this.list.length-1]; this.list.pop(); if (f.h) f.h.remove(); else this.ctx.movers?.remove(f.m); f.h = null; if (f.st) { if (f.st.who[f.slot] === f) f.st.who[f.slot] = null; f.st = null; } this.free.push(f); }
  go(f, x, z, v, job, then = null) { f.tx = x; f.tz = z; f.v = v; f.job = job; f.then = then; if (f.h) { const q = f.h.walkTo(x, z), id = f.trip = (f.trip || 0) + 1; q?.then?.(() => { if (f.trip === id) { f.x = f.tx; f.z = f.tz; } }); } }
  slot(st, i, o) {                           // where the i-th person of a stop stands: local frame, right = away from the road
    const r = rnd(st.id * 31 + i * 7.7), q = rnd(st.id * 17 + i * 3.1); let l, a; if (st.tram) { const c = st.calls[0], R = c.r, s = R.stops[c.k].s - 17.5 + ((i * 5.3 + r * 4) % 28) - 14; R.point(s, o); const y = R.yaw(s), d = (1.36 + .75 + q * Math.max(.1, st.w - 1.5)) * st.side; o.x += Math.cos(y)*d; o.z -= Math.sin(y)*d; o.yaw = y + (st.side > 0 ? 1 : -1) * Math.PI / 2 + (r - .5) * 1.2; o.y = .14; return o; }
    a = -2.2 + ((i * 1.27 + r * .8) % 6.4); l = st.built ? .15 + q * 1.1 : .25 + q * .9; const c = Math.cos(st.yaw), n = Math.sin(st.yaw); o.x = st.x + c*l + n*a; o.z = st.z - n*l + c*a; o.yaw = st.yaw + Math.PI / 2 + (r - .5) * 1.5; o.y = 0; return o;
  }
  // Keep the stops around the viewer populated. People come walking when the place is in view, otherwise they are just there.
  tend(x, z, want, hour, seen) {
    const o = SL; for (const [st] of this.active) if (Math.hypot(st.x - x, st.z - z) > 175) { for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i].st === st) this.drop(this.list[i]); this.active.delete(st); st.who = null; }
    if (!want) return; for (const st of this.net.stops) { if (Math.hypot(st.x - x, st.z - z) > 135 || !this.ctx.tiles.ready(st.x, st.z)) continue; const fresh = !st.who; if (fresh) { st.who = []; this.active.set(st, 1); st.max = Math.round((st.tram ? 9 : Math.min(7, 1.5 + st.calls.length * .9)) * hour * (.55 + rnd(st.id) * .9)); }
      for (let i = 0; i < st.max; i++) { if (st.who[i]) continue; if (!fresh && Math.random() > .05) continue; this.slot(st, i, o); if (!this.ctx.geo.free(o.x, o.z, .22)) { st.who[i] = BLOCK; continue; }
        let f; if (fresh || !seen(o.x, o.z)) f = this.add(o.x, o.z, o.yaw); else { const s = Math.random() < .5 ? 1 : -1, d = 16 + Math.random() * 14, wx = o.x - Math.sin(st.yaw) * d * s, wz = o.z - Math.cos(st.yaw) * d * s; if (!this.ctx.geo.free(wx, wz, .25)) continue; f = this.add(wx, wz, o.yaw); if (f) this.go(f, o.x, o.z, 1.25, 'wait'); }
        if (!f) return; f.st = st; f.slot = i; f.face = o.yaw; f.y = o.y; st.who[i] = f; } }
  }
  update(dt, cam, seen, quality) {
    const S = this.stand, ctx = this.ctx; for (let i = this.list.length - 1; i >= 0; i--) { const f = this.list[i]; f.age += dt; const dx = f.tx - f.x, dz = f.tz - f.z, d = Math.hypot(dx, dz);
      if (f.h) { if (f.h.x !== undefined) { f.x = f.h.x; f.z = f.h.z; } }
      else if (d > .06 && f.v) { const m = Math.min(d, f.v * dt); let nx = f.x + dx/d*m, nz = f.z + dz/d*m; if (f.job === 'leave' && ctx.geo.wallDistance(nx, nz, .6) < .3) { f.tx = f.x; f.tz = f.z; } else { f.x = nx; f.z = nz; } const w = Math.atan2(-dx, -dz); f.yaw += Math.atan2(Math.sin(w - f.yaw), Math.cos(w - f.yaw)) * Math.min(1, dt * 9); f.ph += m * 4.4; f.sp += (.5 - f.sp) * Math.min(1, dt * 8); f.m.vx = dx/d*f.v; f.m.vz = dz/d*f.v; }
      else { f.sp *= Math.max(0, 1 - dt * 9); f.m.vx = f.m.vz = 0; if (f.job === 'wait' && f.face !== undefined) f.yaw += Math.atan2(Math.sin(f.face - f.yaw), Math.cos(f.face - f.yaw)) * Math.min(1, dt * 3); }
      if (!f.h) { f.m.x = f.x; f.m.z = f.z; f.m.yaw = f.yaw; ctx.movers?.update(f.m); }
      if (d < .3 && f.then) { const g = f.then; f.then = null; g(f); if (this.list[i] !== f) continue; }
      if (f.job === 'leave') { const far = Math.hypot(f.x - cam.x, f.z - cam.z); if (d < .3 && f.age > 6) { f.job = 'idle'; f.v = 0; } if (far > 110) { this.drop(f); continue; } } if (f.job === 'idle' && (!seen(f.x, f.z) || f.age > 90)) { this.drop(f); continue; }
      if (!f.h && Math.hypot(f.x - cam.x, f.z - cam.z) < 130) S.put(f.x, f.y, f.z, f.yaw, f.seed, f.ph, f.sp, 0); }
  }
}
export const BLOCK = { blocked: true, busy: true }; const SL = { x: 0, z: 0, yaw: 0, y: 0 };
export { rnd };
