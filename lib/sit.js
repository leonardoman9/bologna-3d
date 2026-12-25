// Sitting down, anywhere there is a chair, a stool or a bench: one system for every bar, café, room, train and pavement.
// Layers only say where their seats are (sitting(ctx).add(fn)); looking at a free one and pressing E sits down.
//
// A seat: { x, z (world), floor (absolute height of the floor it stands on, number or function), h (seat height), yaw (the
// way one looks: 0 is -z), venue (from venue()), table: { x, z, top (above the floor) }, eye (camera above the floor),
// gone() (it is not there any more), taken() (somebody the crowd system does not know about), bench: true, film: true }.
// Seat objects should be kept, not remade at every call: identity is what tells one seat from another.

import { behindWall } from './reach.js';

const EYE = 1.7, REACH = 2.0, SEATED_EYE = .7;

export function sitting(ctx) { return ctx.sit ||= new Sitting(ctx); }

class Sitting {
  constructor(ctx) { this.ctx = ctx; this.providers = []; this.venues = []; this.current = null; this.found = []; this.onSit = []; this.onStand = []; }
  add(near) { this.providers.push(near); }
  // a place that serves: menu is [[name, price, food id]]; `zone` [x, z, r] gives it the street chairs that stand there
  venue(v) { if (v.zone) this.venues.push(v); return { service: 'tavolo', menu: null, ...v }; }
  venueAt(x, z) { return this.venues.find(v => Math.hypot(x - v.zone[0], z - v.zone[1]) < v.zone[2]) || null; }
  height(x, z) { return this.ctx.geo.height?.(x, z) ?? 0; }
  floorOf(s) { return typeof s.floor === 'function' ? s.floor() : s.floor ?? this.height(s.x, s.z); }
  // the layers that fill their seats with people ask this, so that nobody is put on the walker's knees
  mine(x, z, r = .5) { const s = this.current?.seat; return !!s && Math.hypot(x - s.x, z - s.z) < r; }
  seatsAround(x, z, feet) {
    const out = this.found; out.length = 0;
    const push = s => { if (Math.abs(s.x - x) < REACH + 1 && Math.abs(s.z - z) < REACH + 1 && Math.abs(this.floorOf(s) - feet) < 1.15 && !s.gone?.() && !(s.prop ||= this.propUnder(s))?.moved) out.push(s); };
    for (const p of this.providers) p(x, z, feet, push);
    return out;
  }
  occupied(s) {
    if (s.taken?.()) return true;
    const P = this.ctx.people?.list; if (!P) return false; const floor = this.floorOf(s);
    for (const p of P) {
      if (!p.on || p.hidden) continue; const at = p.home || p;            // somebody knocked off their chair still owns it
      if (Math.abs(at.x - s.x) > .42 || Math.abs(at.z - s.z) > .42 || Math.hypot(at.x - s.x, at.z - s.z) > .42) continue;
      if (Math.abs(this.height(at.x, at.z) + at.y - floor) < 1.3) return true;
    }
    return false;
  }
  // the seat one is looking at, within arm's reach: { seat, free }
  gaze() {
    const ctx = this.ctx, P = ctx.player, cam = ctx.camera, feet = cam.position.y + this.height(P.x, P.z) - EYE;
    const yaw = cam.rotation.y, pitch = cam.rotation.x, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    if (pitch > .3) return null;
    let best = null, score = 1e9, busy = false;
    for (const s of this.seatsAround(P.x, P.z, feet)) {
      const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz); if (d > REACH || d < .12) continue;
      const a = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))); if (a > .62) continue;
      const low = Math.atan2(this.floorOf(s) + s.h - (feet + EYE), Math.max(.3, d)); if (Math.abs(pitch - low) > .95) continue;
      if (behindWall(ctx, P.x, P.z, s.x, s.z, feet - this.height(P.x, P.z))) continue;      // feet: with the hill, as floorOf
      // a free seat wins over a taken one beside it
      const taken = this.occupied(s), k = a + d * .25 + (taken ? .4 : 0); if (k < score) { score = k; best = s; busy = taken; }
    }
    return best ? { seat: best, free: !busy } : null;
  }
  // the loose piece of furniture under a seat (lib/indoor.js), so that a chair that is shoved tips its sitter off
  propUnder(s) {
    const list = this.ctx.indoorProps?.props; if (!list) return null; const floor = this.floorOf(s);
    for (const p of list) {
      if (Math.abs(p.x - s.x) > 3 || Math.abs(p.z - s.z) > 3 || Math.abs(p.floor - floor) > .45 || p.height > 1.45) continue;
      const c = Math.cos(p.yaw), k = Math.sin(p.yaw), dx = s.x - p.x, dz = s.z - p.z;
      if (Math.abs(dx * c - dz * k) < p.rx + .04 && Math.abs(dx * k + dz * c) < p.rz + .04) return p;
    }
    return null;
  }
  sit(seat) {
    const ctx = this.ctx; if (this.current || ctx.mode !== 'walk' || (ctx.driver && ctx.driver.kind !== 'walk')) return false;
    if (this.occupied(seat) || seat.gone?.() || this.propUnder(seat)?.moved) return false;
    const P = ctx.player, cam = ctx.camera.position, was = ctx.driver, floor = this.floorOf(seat);
    const eye = seat.eye ?? seat.h + SEATED_EYE, fwd = seat.forward ?? 0;
    const to = [seat.x - Math.sin(seat.yaw) * fwd, floor + eye, seat.z - Math.cos(seat.yaw) * fwd];
    const from = [cam.x, cam.y + this.height(cam.x, cam.z), cam.z], prop = this.propUnder(seat);
    const cur = this.current = { seat, was, floor, eye, back: [P.x, P.z], t: 0, to, prop };
    const home = prop && prop.at.clone();
    const driver = cur.driver = {
      kind: 'seat', seated: true,
      leave: () => { this.stand(); ctx.driver?.leave?.(); },          // moved away by something else: the walker below goes too
      key: code => { if (code === 'KeyE' || code === 'Space') this.stand(); },
      update: (dt, input) => {
        cur.t += dt;
        if (seat.gone?.() || (prop && (prop.moved || prop.at.distanceTo(home) > .07))) return this.stand('La sedia si è mossa.');
        if (this.struck(seat, floor)) return this.stand('Attenzione!');
        if (cur.t > .45 && (input.x || input.y) && !this.busy?.()) return this.stand();
        const k = Math.min(1, cur.t / .45), e = k * k * (3 - 2 * k);
        P.x = seat.x; P.z = seat.z; P.speed = 0; P.lift = 0; P.yaw = input.yaw;
        const x = from[0] + (to[0] - from[0]) * e, z = from[2] + (to[2] - from[2]) * e, y = from[1] + (to[1] - from[1]) * e;
        ctx.camera.position.set(x, y - this.height(x, z), z); ctx.camera.rotation.set(input.pitch, input.yaw, 0, 'YXZ');
      },
    };
    ctx.driver = driver; P.x = seat.x; P.z = seat.z; P.speed = 0;
    ctx.look?.(seat.yaw, seat.film ? seat.pitch ?? 0 : -.3);
    for (const f of this.onSit) f(cur);
    return true;
  }
  // a vehicle at speed where one sits
  struck(seat, floor) {
    if (Math.abs(floor - this.height(seat.x, seat.z)) > 1.2) return false;
    const near = this.ctx.movers?.near(seat.x, seat.z, 8, this.near ||= []); if (!near) return false;
    for (const m of near) {
      if (m.kind === 'ped' || Math.hypot(m.vx || 0, m.vz || 0) < 1.2) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw), dx = seat.x - m.x, dz = seat.z - m.z;
      if (Math.abs(dx * c - dz * s) < m.hw + .35 && Math.abs(dx * s + dz * c) < m.hl + .35) return true;
    }
    return false;
  }
  stand(why) {
    const cur = this.current; if (!cur) return; this.current = null; const ctx = this.ctx;
    if (ctx.driver === cur.driver) {
      ctx.driver = cur.was;
      const [x, z] = cur.back;
      // a room that walks the player keeps its own position: it was never moved
      if (!cur.was) ctx.placePlayer?.(x, z, ctx.player.yaw);      // where one stood: walkable by definition
      else { ctx.player.x = x; ctx.player.z = z; }
    }
    for (const f of this.onStand) f(cur, why);
  }
}
