// A person hit by something stops being a posed figure: thirteen weighted points held together by bones, moved by
// position-based dynamics against the ground, walls, posts and vehicles. Where and how the blow lands decides which
// points get the speed, so a bumper sweeps the legs, a fist snaps the head back and a bus throws the whole body.
// Each frame the points are read back as the joint angles of the drawn figure (lib/people-shader.js).
import { K } from './people-pose.js';
import { onBox } from './people-phys.js';
import { spans, STEP } from './geo.js';
const G = 11, H = 1 / 120, GC = 16, MAX = [10, 14, 18];       // gravity is a touch heavy on purpose; bodies at once, by quality
const RISE = .3, MOVED = .03, SANK = .1;       // a floor this far over a point is a wall to it; a point's floor is asked again once it has moved
const ARM = Math.cos(80 * Math.PI / 180);      // no upper arm farther than this from the trunk (cosine from hanging along it)
const UNDER = { car: .42, bus: .5, tram: .35 }, TWO = { moto: 1, bike: 1 };      // room under a vehicle; those that only have two wheels in line
const LIFT = 3;       // no vehicle throws anybody upwards faster than this (m/s)
const rest = f => Math.cos((15 + 40 * (f - Math.floor(f))) * Math.PI / 180);      // where one's own arm is called back to: 15 to 55 degrees
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, EMPTY = [];
// hips, shoulders, head, elbows, hands, knees, feet (left before right): side, height when standing, radius, weight
const HL = 0, HR = 1, SL = 2, SR = 3, HD = 4, EL = 5, ER = 6, AL = 7, AR = 8, KL = 9, KR = 10, FL = 11, FR = 12, N = 13;
const REST = [[-.092, .92, .11, 3], [.092, .92, .11, 3], [-.19, 1.41, .09, 2.5], [.19, 1.41, .09, 2.5], [0, 1.66, .11, 1.5], [-.21, 1.115, .06, 1], [.21, 1.115, .06, 1], [-.22, .83, .05, .6], [.22, .83, .05, .6], [-.095, .49, .07, 1.5], [.095, .49, .07, 1.5], [-.095, .08, .06, 1], [.095, .08, .06, 1]];
// the bit of p.cut (lib/limbs.js) that takes each point away: a severed head, arm or leg
export const SEVERED = [0, 0, 0, 0, 1, 2, 4, 2, 4, 8, 16, 8, 16];
const BONES = [[HL, HR], [SL, SR], [HL, SL], [HR, SR], [HL, SR], [HR, SL], [HD, SL], [HD, SR], [SL, EL], [EL, AL], [SR, ER], [ER, AR], [HL, KL], [KL, FL], [HR, KR], [KR, FR]];
const SOFT = [[HD, HL, .15], [HD, HR, .15]];          // the neck gives a little
const APART = [[SL, AL, .28], [SR, AR, .28], [HL, FL, .38], [HR, FR, .38], [KL, KR, .15], [FL, FR, .13], [EL, HL, .14], [ER, HR, .14], [HD, KL, .3], [HD, KR, .3]];
const dist = (a, b) => Math.hypot(REST[a][0] - REST[b][0], REST[a][1] - REST[b][1]);
for (const l of [BONES, SOFT]) for (const b of l) b.push(dist(b[0], b[1]));

function foldJoint(x, a, m, c, sign, bx, by, bz) {
  const i = a*3, j = m*3, k = c*3, d = ((x[j] - (x[i]+x[k])/2)*bx + (x[j+1] - (x[i+1]+x[k+1])/2)*by + (x[j+2] - (x[i+2]+x[k+2])/2)*bz) * sign;
  if (d >= 0) return;
  const f = -d * sign * .5;
  x[j] += bx*f; x[j+1] += by*f; x[j+2] += bz*f; x[i] -= bx*f*.25; x[i+1] -= by*f*.25; x[i+2] -= bz*f*.25; x[k] -= bx*f*.25; x[k+1] -= by*f*.25; x[k+2] -= bz*f*.25;
}
function localDir(x, F, a, b, out) {
  const i = a*3, j = b*3; let dx = x[j]-x[i], dy = x[j+1]-x[i+1], dz = x[j+2]-x[i+2]; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
  out[0] = dx*F[0] + dy*F[1] + dz*F[2]; out[1] = dx*F[3] + dy*F[4] + dz*F[5]; out[2] = dx*F[6] + dy*F[7] + dz*F[8]; return out;
}
export class Ragdolls {
  constructor(ctx, vehicles) { this.ctx = ctx; this.veh = vehicles; this.free = []; this.n = 0; this.posts = []; this.walls = []; this.near = []; this.props = []; this.probe = { x: 0, z: 0, fl: 0 }; this.asked = 0; this.ticks = 0; this.list = []; this.onFull = p => this.settle(p); }
  get cap() { return MAX[Math.max(0, Math.min(2, this.ctx.quality ?? 1))]; }

  // hit: h = height of the blow above the feet, spread = how much of the body it reaches, base = speed the rest still gets, up
  start(p, vx, vz, hit) {
    if (!p.rag) { if (this.n >= this.cap && !this.makeRoom()) return false; this.n++; this.list.push(p); p.rag = this.free.pop() || { x: new Float32Array(N * 3), o: new Float32Array(N * 3), floor: new Float32Array(N), at: new Float32Array(N * 3) }; }
    const r = p.rag, s = p.scale; r.floor.fill(0); r.at.fill(NaN); r.deck = false;      // floor: under each point, over p.fl
    const own = p.seed ?? Math.random(); r.restL = rest(own * 7.31); r.restR = rest(own * 13.7 + .5);
    if (p.fl === undefined) p.fl = this.floorAt(p, p.x, p.z, p.own?.floor ? 0 : this.ctx.geo.floor?.(p.x, p.z) || 0, !!this.ctx.geo.floorFor); r.t = 0; r.quiet = 0; r.acc = 0; r.s = s; r.over = null; r.lying = false; r.grip = hit.grip ?? 1;
    if (p.own?.room) r.room = (x, z) => p.own?.room?.(x, z, p) ?? true;
    this.place(p, r.x);                                  // the body starts exactly as it is being drawn
    const x = r.x, tall = Math.max(x[HL*3+1], x[HR*3+1], x[SL*3+1], x[SR*3+1]) - p.y; r.low = r.lying = tall < .6 * s; r.front = r.rear = -1e9;      // whoever is already on the ground is so from the first instant: a bumper passes over them
    for (let i = 0; i < N; i++) {
      const j = i * 3, h = (r.x[j+1] - p.y) / s, k = hit.base + (1 - hit.base) * Math.exp(-(((h - hit.h) / hit.spread) ** 2)), wob = .25;
      r.o[j] = r.x[j] - (vx * k + (Math.random() - .5) * wob) * H; r.o[j+1] = r.x[j+1] - (hit.up || 0) * k * H; r.o[j+2] = r.x[j+2] - (vz * k + (Math.random() - .5) * wob) * H;
    }
    return true;
  }
  // joint angles -> points (the inverse of write)
  place(p, out) {
    const q = p.pose, s = p.scale, put = (i, v) => { let [x, y, z] = v; y -= .95;
      const t = -q[K.tilt], ct = Math.cos(t), st = Math.sin(t); [y, z] = [ct*y - st*z, st*y + ct*z];
      const d = q[K.side], cd = Math.cos(d), sd = Math.sin(d); [x, y] = [cd*x - sd*y, sd*x + cd*y];
      const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw); [x, z] = [cy*x + sy*z, cy*z - sy*x];
      out[i*3] = p.x + x*s; out[i*3+1] = Math.max(REST[i][2]*s, p.y + (y + .95 - q[K.drop])*s); out[i*3+2] = p.z + z*s; };
    const rx = ([x, y, z], a) => [x, Math.cos(a)*y - Math.sin(a)*z, Math.sin(a)*y + Math.cos(a)*z], rz = ([x, y, z], a) => [Math.cos(a)*x - Math.sin(a)*y, Math.sin(a)*x + Math.cos(a)*y, z];
    const add = (a, v, l) => [a[0] + v[0]*l, a[1] + v[1]*l, a[2] + v[2]*l], torso = v => add([0, 1.04, 0], rx([v[0], v[1] - 1.04, v[2]], -q[K.pitch]), 1);
    put(HD, torso(add([0, 1.515, 0], rz(rx([0, 1, 0], -q[K.nod]), q[K.tip]), .145)));
    for (let L = 0; L < 2; L++) {
      const g = L ? 1 : -1, ap = q[L ? K.aRp : K.aLp], ao = g * q[L ? K.aRo : K.aLo], w = q[L ? K.aRe : K.aLe], tw = q[L ? K.aRt : K.aLt];
      const sh = [g*.19, 1.41, 0], el = add(sh, rx(rz([0, -1, 0], ao), ap), .295), ha = add(el, rx(rz([-Math.sin(w)*Math.sin(tw), -Math.cos(w), -Math.sin(w)*Math.cos(tw)], ao), ap), .287);
      put(SL + L, torso(sh)); put(EL + L, torso(el)); put(AL + L, torso(ha));
      const lp = q[L ? K.lRp : K.lLp], lo = g * q[L ? K.lRo : K.lLo], k = q[L ? K.lRk : K.lLk], hip = [g*.092, .92, 0], lt = (p.row ? p.row[56 + L] : p.turn?.[L]) || 0, kn = add(hip, rz(rx([0, -1, 0], lp), lo), .43), ft = add(kn, rz(rx([Math.sin(lt)*Math.sin(k), -Math.cos(k), Math.cos(lt)*Math.sin(k)], lp), lo), .41);
      put(HL + L, hip); put(KL + L, kn); put(FL + L, ft);
    }
  }
  stop(p) { if (!p.rag) return; p.rag.room = null; this.free.push(p.rag); p.rag = null; this.n--; const i = this.list.indexOf(p), q = this.list.pop(); if (q !== p) this.list[i] = q; }
  // No room for one more: whoever has been lying nearly still the longest is left as they are. Never somebody on a
  // shoulder, in the air or still moving.
  makeRoom() {
    let best = null, quiet = .1;
    for (let i = 0; i < this.list.length; i++) { const q = this.list[i], r = q.rag; if (!q.held && r.quiet > quiet && r.x[HL*3+1] - r.floor[HL] < .6 * r.s) { best = q; quiet = r.quiet; } }
    if (!best) return false;
    const mine = this.p; this.p = best; this.lay(best); this.write(best); this.onFull(best); this.p = mine; return !best.rag && this.n < this.cap;
  }

  // walls, posts and vehicles around the body, gathered once per frame
  gather(x, z) {
    const geo = this.ctx.geo, W = this.walls, P = this.posts, V = this.near, R = 3; W.length = P.length = V.length = 0;
    const p = this.p, own = p?.own?.room;      // (those below the station or aboard a train: the street's things are not round them)
    const base = this.level(p), y = base + .5;      // only what stands on the body's own level
    if (!own) for (let i = Math.floor((x-R)/GC); i <= Math.floor((x+R)/GC); i++) for (let j = Math.floor((z-R)/GC); j <= Math.floor((z+R)/GC); j++) {
      for (const w of geo.walls.m.get(i*4096+j) || EMPTY) if (!w.off && !w.meshed && spans(w, y)) W.push(w);
      for (const q of geo.posts.m.get(i*4096+j) || EMPTY) if (!q.off && q.r > 0 && spans(q, y) && Math.abs(q.x - x) < R && Math.abs(q.z - z) < R) P.push(q);
    }
    if (!own && Math.abs(base) < 1.2) { const near = this.ctx.props?.solidNear?.(x, z, R, this.props); if (near) for (let k = 0; k < near.length; k++) { const q = near[k]; if (!q.posts) P.push(q); } }
    for (const m of this.veh) if (Math.abs(m.x - x) < 9 && Math.abs(m.z - z) < 9 && !(p && geo.apart?.(p, m)) && !(base < -1.5 && !own && !(m.deep || m.ref?.deep))) V.push(m);      // (nor the street's traffic on whoever lies under it)
  }
  // the height of the floor a body is on, over the local ground
  level(p) { return (p?.fl || 0) + (p?.rag ? p.rag.floor[HL] : 0); }
  // The floor under (x, z) for whoever is at height y: their own place's (those below the station or aboard a train), or
  // the city's. deck: somebody on a bridge one walks on, which only geo.floorFor knows (layers/stalingrado.js).
  floorAt(p, x, z, y, deck) {
    this.asked++;
    if (p.own?.floor) { const q = this.probe; q.x = x; q.z = z; q.fl = y; return p.own.floor(x, z, q) || 0; }
    const geo = this.ctx.geo; let f = geo.floor?.(x, z, y) || 0;
    if (deck) { const s = geo.floorFor(p, x, z); if (s > f && s <= y + STEP) f = s; }
    return f;
  }
  // the floor under every point, at that point's height: asked again only for the points that have moved
  floors(p, force) {
    const r = p.rag, x = r.x, o = r.o, at = r.at, F = r.floor, base = p.fl || 0, geo = this.ctx.geo;
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      if (!force && Math.abs(x[j] - at[j]) + Math.abs(x[j+2] - at[j+2]) < MOVED && at[j+1] - x[j+1] < SANK) continue;
      const low = x[j+1] - REST[i][2] * r.s, f = this.floorAt(p, x[j], x[j+2], base + low, r.deck) - base;
      if (f - low > RISE && f > F[i]) {      // too high a step: a wall, not something to be lifted onto
        if (!p.own && Math.abs(x[j] - at[j]) + Math.abs(x[j+2] - at[j+2]) < .6) { x[j] = o[j] = at[j]; x[j+2] = o[j+2] = at[j+2]; continue; }
      } else F[i] = f;
      at[j] = x[j]; at[j+1] = x[j+1]; at[j+2] = x[j+2];
    }
  }

  world(r, i, ghost) {
    const x = r.x, o = r.o, j = i * 3, rad = this.p?.cut & SEVERED[i] ? .01 : REST[i][2] * r.s, fl = r.floor[i];      // (nothing rests on a limb that is not there)
    let px = x[j], py = x[j+1], pz = x[j+2], touch = 0;
    // vehicles: a low bonnet in front and behind, the cabin in the middle, so a body can roll over the top
    let met = false;
    for (const m of this.near) {
      if (m === ghost) continue;                          // being pulled or thrown out of it
      const dx = px - m.x, dz = pz - m.z, s = Math.sin(m.yaw), c = Math.cos(m.yaw), lx = dx*c - dz*s, lz = -dx*s - dz*c, W = m.hw + rad, L = m.hl + rad;
      if (Math.abs(lx) >= W || Math.abs(lz) >= L) continue;
      // two wheels in line go over whoever lies there: a narrow strip that presses, and nothing else of them touches
      if (r.low && TWO[m.kind] && !(m.air > .2)) {
        const axle = m.hl * .7; if (Math.abs(lx) > .12 || Math.abs(Math.abs(lz) - axle) > .22) continue;
        py = Math.max(fl + rad, Math.min(py, fl + rad + .03)); o[j+1] = py; r.quiet = 0; this.bumped(r, m, lz > 0 ? 1 : -1); continue;
      }
      // somebody already on the ground goes under: there is room between the wheels, and the wheels press them down
      if (r.low && UNDER[m.kind] && !(m.air > .2)) {
        const room = fl + UNDER[m.kind]; if (py > room + .22) { py = Math.max(room, py - .05); o[j+1] = py; } else if (py > room) { py = room; o[j+1] = py; }
        const axle = m.hl * .6, wheel = Math.abs(lx) > m.hw - .34 && Math.abs(lx) < m.hw + .04 && Math.abs(Math.abs(lz) - axle) < .34;
        if (wheel) { py = Math.max(fl + rad, Math.min(py, fl + rad + .03)); o[j+1] = py; o[j] += (px - o[j]) * .8; o[j+2] += (pz - o[j+2]) * .8; r.quiet = 0;
          this.bumped(r, m, lz > 0 ? 1 : -1); }
        o[j] += (px - o[j]) * .12; o[j+2] += (pz - o[j+2]) * .12; continue;      // the road holds them, the underside only brushes past
      }
      const big = m.kind === 'bus' || m.kind === 'tram', top = fl + (big ? 3 : m.kind !== 'car' ? 1.0 : lz > m.hl * .3 || lz < -m.hl * .7 ? .88 : 1.42) + rad;
      if (py >= top) continue;
      met = true;
      const side = W - Math.abs(lx), end = L - Math.abs(lz), up = top - py, mx = (m.vx || 0) * H * .65, mz = (m.vz || 0) * H * .65;   // the blow is not elastic
      if (m.hl > 0 && Math.hypot(mx, mz) > .5 * H) { r.t = Math.min(r.t, 1.2); r.quiet = 0; if (r.low && r.over !== m) this.ran(r, m);
        if (r.low) { o[j+1] -= Math.random() * .25 * H; o[j] += (Math.random() - .5) * .3 * H; o[j+2] += (Math.random() - .5) * .3 * H; } }      // jostled about under the bumper
      if (up < side && up < end) { py = top; o[j+1] = py; o[j] += (px - o[j] - mx) * .08; o[j+2] += (pz - o[j+2] - mz) * .08; continue; }
      // after the first blow the body rides up and the vehicle goes under it, instead of being carried on the nose
      if (!r.low && r.t > .3 && Math.hypot(m.vx || 0, m.vz || 0) > 5) { const rise = Math.min(.022, top - py); py += rise; o[j+1] += rise * .75; continue; }
      const ux = side < end ? Math.sign(lx) || 1 : 0, uz = side < end ? 0 : Math.sign(lz) || 1, push = Math.min(side, end);
      const nx = ux*c - uz*s, nz = -ux*s - uz*c; px += nx * push; pz += nz * push; o[j] += nx * push; o[j+2] += nz * push;
      const vn = (px - o[j] - mx)*nx + (pz - o[j+2] - mz)*nz; if (vn < 0) { o[j] += nx * vn * .95; o[j+2] += nz * vn * .95; o[j+1] -= Math.min(.0015, -vn * .1); }    // and it lifts a little
    }
    if (met && py - o[j+1] > LIFT * H) o[j+1] = py - LIFT * H;
    for (const q of this.posts) { const dx = px - q.x, dz = pz - q.z, d = Math.hypot(dx, dz), min = q.r + rad; if (d >= min || d < 1e-5) continue; const ux = dx/d, uz = dz/d, ex = q.x + ux*min - px, ez = q.z + uz*min - pz; px += ex; pz += ez; o[j] += ex; o[j+2] += ez; const vn = (px - o[j])*ux + (pz - o[j+2])*uz; if (vn < 0) { o[j] += ux*vn*1.1; o[j+2] += uz*vn*1.1; } touch = .5; }
    for (const w of this.walls) {
      const ax = w.a[0], az = w.a[1], ex = w.b[0]-ax, ez = w.b[1]-az, L2 = ex*ex + ez*ez; if (L2 < 1e-4) continue;
      const u = clamp(((px-ax)*ex + (pz-az)*ez) / L2, 0, 1), dx = px-ax-ex*u, dz = pz-az-ez*u; if (dx*dx + dz*dz > .25) continue;
      let nx = -ez, nz = ex; const L = Math.sqrt(L2); nx /= L; nz /= L;
      if ((o[j]-ax)*nx + (o[j+2]-az)*nz < 0) { nx = -nx; nz = -nz; }       // stays on the side it came from
      const d = (px-ax)*nx + (pz-az)*nz, v = ((px-ax)*ex + (pz-az)*ez) / L2; if (d >= rad || d < -.4 || v < -.02 || v > 1.02) continue;
      px += nx*(rad-d); pz += nz*(rad-d); o[j] += nx*(rad-d); o[j+2] += nz*(rad-d); const vn = (px - o[j])*nx + (pz - o[j+2])*nz; if (vn < 0) { o[j] += nx*vn*1.1; o[j+2] += nz*vn*1.1; } touch = .5;
    }
    if (r.room && !r.room(px, pz) && r.room(o[j], o[j+2])) { px = o[j]; pz = o[j+2]; touch = .5; }      // thrown about indoors, one stays in the room
    // buildings that are solid exactly as drawn (layers/asinelli.js): not through anything, resting on what is there
    const shells = this.ctx.shells; if (shells) for (let si = 0; si < shells.length; si++) { const s = shells[si]; if (s.has(px, pz)) {
      const down = s.segment(o[j], o[j+1], o[j+2], 0, py - rad - o[j+1], 0);
      if (down && down.ny > .3) { py = o[j+1] + (py - rad - o[j+1]) * down.t + rad; o[j+1] = py; touch = 1; }
      const dx = px - o[j], dy = py - o[j+1], dz = pz - o[j+2], d = Math.hypot(dx, dy, dz); if (d < 1e-6) continue;
      const k = 1 + rad * .6 / d, h = s.segment(o[j], o[j+1], o[j+2], dx*k, dy*k, dz*k);
      if (h) { const depth = ((o[j] + dx*k*h.t - px)*h.nx + (o[j+1] + dy*k*h.t - py)*h.ny + (o[j+2] + dz*k*h.t - pz)*h.nz) + rad * .6; if (depth > 0) { px += h.nx*depth; py += h.ny*depth; pz += h.nz*depth; o[j] += h.nx*depth*.5; o[j+1] += h.ny*depth*.5; o[j+2] += h.nz*depth*.5; touch = Math.max(touch, .5); } }
    } }
    if (py < fl + rad) { py = fl + rad; touch = 1; if (o[j+1] < py - .02) o[j+1] = py + (o[j+1] - py) * .12; else o[j+1] = py; }
    x[j] = px; x[j+1] = py; x[j+2] = pz;
    if (touch) { o[j] += (px - o[j]) * .09 * touch * r.grip; o[j+2] += (pz - o[j+2]) * .09 * touch * r.grip; }      // friction: heavy things do not skate
  }

  // one jolt for each axle that goes over (however long it stays on the body, and with two axles on it at once)
  bumped(r, m, which) {
    if (Math.hypot(m.vx || 0, m.vz || 0) <= .4) return;
    if (r.over !== m) r.front = r.rear = -1e9;
    const now = this.ticks, last = which > 0 ? r.front : r.rear; if (which > 0) r.front = now; else r.rear = now;
    if (now - last > 30) this.ran(r, m); else r.over = m;
  }
  ran(r, m) {
    r.over = m; const vx = m.vx || 0, vz = m.vz || 0;
    if (!(m.air > .2)) this.ctx.bus?.emit('runover', { x: m.x, z: m.z, vx, vz, m, person: this.p });
  }

  pull(r, a, b, len, k, only) {
    const x = r.x, i = a*3, j = b*3, dx = x[j]-x[i], dy = x[j+1]-x[i+1], dz = x[j+2]-x[i+2], d = Math.hypot(dx, dy, dz) || 1e-6;
    if (only && d >= len) return;
    const wa = 1/REST[a][3], wb = 1/REST[b][3], f = (d - len) / d * k / (wa + wb);
    x[i] += dx*f*wa; x[i+1] += dy*f*wa; x[i+2] += dz*f*wa; x[j] -= dx*f*wb; x[j+1] -= dy*f*wb; x[j+2] -= dz*f*wb;
  }

  // knees and elbows only fold the right way, thighs do not swing far behind the back (B = which way the back faces)
  limits(r, bx, by, bz) {
    const x = r.x;
    foldJoint(x, HL, KL, FL, -1, bx, by, bz); foldJoint(x, HR, KR, FR, -1, bx, by, bz); foldJoint(x, SL, EL, AL, 1, bx, by, bz); foldJoint(x, SR, ER, AR, 1, bx, by, bz);
    for (let n = 0; n < 2; n++) { const h = n ? HR : HL, k = n ? KR : KL, i = h*3, j = k*3, d = (x[j]-x[i])*bx + (x[j+1]-x[i+1])*by + (x[j+2]-x[i+2])*bz - .1 * r.s; if (d > 0) { x[j] -= bx*d*.4; x[j+1] -= by*d*.4; x[j+2] -= bz*d*.4; x[i] += bx*d*.15; x[i+1] += by*d*.15; x[i+2] += bz*d*.15; } }
    this.arms(r);
  }
  // Shoulders: nobody lands like a shop dummy, arms straight out. A hard limit, and a slight call towards one's own resting
  // angle that fades within half a second (half as strong in whoever died of the blow). F = the body's frame, from limits.
  arms(r) {
    const x = r.x, F = this.F, tone = Math.max(.02, .1 * Math.exp(-r.t / .5)) * (this.p?.dead ? .5 : 1);
    for (let n = 0; n < 2; n++) {
      const s = (SL + n) * 3, e = (EL + n) * 3, h = (AL + n) * 3, dx = x[e] - x[s], dy = x[e+1] - x[s+1], dz = x[e+2] - x[s+2], l = Math.hypot(dx, dy, dz) || 1;
      const c = -(dx*F[3] + dy*F[4] + dz*F[5]) / l, want = n ? r.restR : r.restL, k = c < ARM ? .25 : tone; if (k < .001) continue;
      // the same way out from the trunk as it is now (to its own side if it lies right along it), at the resting angle
      let ax = dx/l + c*F[3], ay = dy/l + c*F[4], az = dz/l + c*F[5], a = Math.hypot(ax, ay, az);
      if (a < .05) { const side = n ? 1 : -1; ax = F[0]*side; ay = F[1]*side; az = F[2]*side; a = 1; }
      const out = Math.sqrt(1 - want*want) / a, mx = ((ax*out - F[3]*want)*l - dx) * k, my = ((ay*out - F[4]*want)*l - dy) * k, mz = ((az*out - F[5]*want)*l - dz) * k;
      x[e] += mx; x[e+1] += my; x[e+2] += mz; x[h] += mx; x[h+1] += my; x[h+2] += mz; x[s] -= mx*.3; x[s+1] -= my*.3; x[s+2] -= mz*.3;
    }
  }
  // the body's own directions: right, up, back
  frame(x) {
    const F = this.F ||= new Float32Array(9);
    let ux = (x[SL*3]+x[SR*3]-x[HL*3]-x[HR*3])/2, uy = (x[SL*3+1]+x[SR*3+1]-x[HL*3+1]-x[HR*3+1])/2, uz = (x[SL*3+2]+x[SR*3+2]-x[HL*3+2]-x[HR*3+2])/2, l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    let rx = x[HR*3]-x[HL*3] + x[SR*3]-x[SL*3], ry = x[HR*3+1]-x[HL*3+1] + x[SR*3+1]-x[SL*3+1], rz = x[HR*3+2]-x[HL*3+2] + x[SR*3+2]-x[SL*3+2];
    const d = rx*ux + ry*uy + rz*uz; rx -= d*ux; ry -= d*uy; rz -= d*uz; l = Math.hypot(rx, ry, rz) || 1; rx /= l; ry /= l; rz /= l;
    F[0] = rx; F[1] = ry; F[2] = rz; F[3] = ux; F[4] = uy; F[5] = uz; F[6] = ry*uz - rz*uy; F[7] = rz*ux - rx*uz; F[8] = rx*uy - ry*ux; return F;
  }

  // one frame; true once the body has come to rest
  step(p, dt) {
    this.p = p;
    const r = p.rag, x = r.x, o = r.o;
    const geo = this.ctx.geo; r.deck = !p.own && !!geo.floorFor && geo.floorFor(p, p.x, p.z) - (geo.floor?.(p.x, p.z) || 0) > .05;
    this.floors(p);
    this.gather((x[0] + x[3]) / 2, (x[2] + x[5]) / 2);
    r.acc = Math.min(r.acc + dt, H * 8); r.t += dt;
    while (r.acc >= H) {
      r.acc -= H; this.ticks++;
      for (let i = 0; i < N*3; i += 3) { const k = Math.min(.998, .15 / (Math.hypot(x[i]-o[i], x[i+1]-o[i+1], x[i+2]-o[i+2]) || 1e-9)), vx = (x[i]-o[i]) * k, vy = (x[i+1]-o[i+1]) * k, vz = (x[i+2]-o[i+2]) * k; o[i] = x[i]; o[i+1] = x[i+1]; o[i+2] = x[i+2]; x[i] += vx; x[i+1] += vy - G*H*H; x[i+2] += vz; }
      for (let n = 0; n < 4; n++) {
        for (const b of BONES) this.pull(r, b[0], b[1], b[2] * r.s, 1);
        for (const b of SOFT) this.pull(r, b[0], b[1], b[3] * r.s, b[2]);
        for (const b of APART) this.pull(r, b[0], b[1], b[2] * r.s, .5, true);
      }
      const F = this.frame(x); this.limits(r, F[6], F[7], F[8]);
      r.low = Math.max(x[HL*3+1] - r.floor[HL], x[HR*3+1] - r.floor[HR], x[SL*3+1] - r.floor[SL], x[SR*3+1] - r.floor[SR]) < (r.lying ? .8 : .5) * r.s && (r.lying || r.t > .15);
      for (let i = 0; i < N; i++) this.world(r, i, p.ghost);
      if (p.ghost && r.t > .55 && !onBox(p.ghost, x[0], x[2], .35)) p.ghost = null;
    }
    let fast = 0; for (let i = 0; i < 5; i++) { const j = i*3; fast = Math.max(fast, Math.hypot(x[j]-o[j], x[j+1]-o[j+1], x[j+2]-o[j+2]) / H); }
    r.quiet = fast < .35 ? r.quiet + dt : 0;
    const done = r.quiet > .25 && r.t > .6 || r.t > 4.5 && fast < 3 || r.t > 20;      // never taken as landed while still falling
    if (done) this.lay(p);
    this.write(p);
    return done;
  }
  // as it is about to lie still: every point on the floor it really has under it
  lay(p) {
    const r = p.rag, x = r.x; this.floors(p, true);
    for (let i = 0; i < N; i++) { const low = r.floor[i] + REST[i][2] * r.s; if (x[i*3+1] < low) x[i*3+1] = r.o[i*3+1] = low; }
  }

  // a blow on one spot of a body already limp: the points round (x, y, z) take the velocity, the others are jolted upwards
  jab(p, x, y, z, vx, vy, vz, up) {
    const r = p.rag, X = r.x, o = r.o; r.t = 0; r.quiet = 0;
    for (let j = 0; j < N*3; j += 3) { const w = Math.exp(-(((X[j] - x)**2 + (X[j+1] - y)**2 + (X[j+2] - z)**2) / .12)), j1 = up * (1 - w) * (.5 + Math.random()); o[j] -= vx * w * H; o[j+1] -= (vy * w + j1) * H; o[j+2] -= vz * w * H; }
  }
  // let go of with a velocity (layers/carry.js)
  fling(p, vx, vy, vz) {
    const r = p.rag, x = r.x, o = r.o; r.t = 0; r.quiet = 0; r.lying = Math.hypot(vx, vz) < 1;
    for (let j = 0; j < N*3; j += 3) { o[j] = x[j] - vx*H; o[j+1] = x[j+1] - vy*H; o[j+2] = x[j+2] - vz*H; }
    r.floor.fill(0); r.at.fill(NaN);      // taken somewhere else since it was last asked
  }
  motion(p, out) { const x = p.rag.x, o = p.rag.o; return out.set((x[0] - o[0])/H, (x[1] - o[1])/H, (x[2] - o[2])/H); }
  slow(p, k) { const x = p.rag.x, o = p.rag.o; for (let j = 0; j < N*3; j += 3) { o[j] = x[j] - (x[j] - o[j])*k; o[j+2] = x[j+2] - (x[j+2] - o[j+2])*k; } }

  // points -> the angles the shader understands
  write(p, x = p.rag.x) {
    const q = p.pose, s = p.scale, F = this.frame(x);
    const up = .05 * s, px = (x[0]+x[3])/2 + F[3]*up, py = (x[1]+x[4])/2 + F[4]*up, pz = (x[2]+x[5])/2 + F[5]*up;
    p.vx = (px - p.x) * 30; p.vz = (pz - p.z) * 30; p.x = px; p.z = pz; p.y = 0;
    // whole body = Ry(yaw) Rz(side) Rx(-tilt), rows of which are read from the frame
    const sb = clamp(F[1], -.999, .999), side = Math.asin(sb), tilt = -Math.atan2(-F[7], F[4]), yaw = Math.atan2(-F[2], F[0]);
    q.fill(0); p.yaw = yaw; q[K.side] = side; q[K.tilt] = tilt; q[K.drop] = .95 - py / s;
    const a = this.a ||= [0, 0, 0], b = this.b ||= [0, 0, 0];
    for (let L = 0; L < 2; L++) {
      const sg = L ? 1 : -1;
      // arm: direction = Rx(p) Rz(sg o) down; the forearm bends about the elbow, turned by the twist
      localDir(x, F, SL + L, EL + L, a); const ap = Math.atan2(-a[2], -a[1]), ao = Math.asin(clamp(a[0], -1, 1));
      localDir(x, F, EL + L, AL + L, b); const c = Math.cos(ap), sn = Math.sin(ap), y1 = c*b[1] + sn*b[2], z1 = c*b[2] - sn*b[1], cz = Math.cos(ao), szz = Math.sin(ao), gx = cz*b[0] + szz*y1, gy = cz*y1 - szz*b[0];
      const bend = Math.acos(clamp(-gy, -1, 1)), tw = bend > .25 ? Math.atan2(-gx, -z1) : 0;
      q[L ? K.aRp : K.aLp] = ap; q[L ? K.aRo : K.aLo] = sg * ao; q[L ? K.aRe : K.aLe] = bend; q[L ? K.aRt : K.aLt] = clamp(tw, -2, 2);
      // leg: direction = Rz(sg o) Rx(p) down; the knee only folds backwards
      localDir(x, F, HL + L, KL + L, a); let lp = Math.asin(clamp(-a[2], -1, 1)), lo = Math.hypot(a[0], a[1]) < .2 ? 0 : Math.atan2(a[0], -a[1]);
      if (a[1] > 0 && Math.hypot(a[0], a[1]) >= .2) { lp = Math.PI - lp; lo = Math.atan2(-a[0], a[1]); }
      localDir(x, F, KL + L, FL + L, b); const co = Math.cos(lo), so = Math.sin(lo), tx = co*b[0] + so*b[1], ty = co*b[1] - so*b[0], cp = Math.cos(lp), sp = Math.sin(lp), ky = cp*ty + sp*b[2], kz = cp*b[2] - sp*ty;
      let knee = Math.acos(clamp(-ky, -1, 1)), turn = Math.sin(knee) > .2 ? Math.atan2(tx, kz) : 0;
      if (Math.abs(turn) > 1.9) { knee = 0; turn = 0; }                       // that would be the knee bending forwards
      turn = clamp(turn, -1.2, 1.2) * Math.min(1, Math.max(0, knee - .2) * 2);
      q[L ? K.lRp : K.lLp] = lp; q[L ? K.lRo : K.lLo] = clamp(sg * lo, -.9, 1.3); q[L ? K.lRk : K.lLk] = Math.min(2.5, knee); if (p.row) p.row[56 + L] = turn; else (p.turn ||= [0, 0])[L] = turn;
    }
    const i = HD*3, hx = x[i] - (x[SL*3]+x[SR*3])/2, hy = x[i+1] - (x[SL*3+1]+x[SR*3+1])/2, hz = x[i+2] - (x[SL*3+2]+x[SR*3+2])/2, l = Math.hypot(hx, hy, hz) || 1;
    const nx = (hx*F[0] + hy*F[1] + hz*F[2])/l, ny = (hx*F[3] + hy*F[4] + hz*F[5])/l, nz = (hx*F[6] + hy*F[7] + hz*F[8])/l;
    q[K.nod] = clamp(Math.asin(clamp(-nz, -1, 1)), -.8, .9); q[K.tip] = clamp(Math.atan2(-nx, ny), -.7, .7);
  }

  // come to rest: hand over to the lying pose, from the direction the body really ended up in
  settle(p) {
    // from now on the body's own floor is the one under its hips: the figure stays exactly where it lies
    const r = p.rag, d = (r.floor[HL] + r.floor[HR]) / 2;
    if (Math.abs(d) > .005) { p.fl = (p.fl || 0) + d; p.pose[K.drop] += d / p.scale; for (let j = 1; j < N*3; j += 3) { r.x[j] -= d; r.o[j] -= d; } for (let i = 0; i < N; i++) r.floor[i] -= d; }
    const F = this.frame(p.rag.x), onBack = F[7] < 0, flat = Math.hypot(F[3], F[5]);
    if (flat > .2) p.yaw = Math.atan2(onBack ? F[3] : -F[3], onBack ? F[5] : -F[5]);
    p.onBack = onBack;
    // flat on the back or front, or sitting: square it to the body's length; on a flank: keep the roll it really has
    if (Math.abs(F[1]) < .7 || F[4] > .66) { p.pose[K.tilt] = (onBack ? -1 : 1) * Math.acos(clamp(F[4], -1, 1)); p.pose[K.side] = 0; }
    this.stop(p);
  }
}
