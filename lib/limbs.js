// Severed limbs: who loses what, and to which blow. Five cuts — the head, an arm above the elbow, a leg above the knee —
// as bits of p.cut, which the people's shader reads (lib/people-shader.js: written negative into the stride). Only an adult
// who is dead, or dies of that very blow, at «Sangue: Completo» (lib/gore.js), and never whoever the story or a place needs
// (lib/protection.js). Fists, kicks, fire, things thrown and ordinary crashes take nothing off, ever.
import { limbsAllowed } from './gore.js';
import { whole } from './protection.js';
import { spans } from './geo.js';
import { ROW } from './people-shader.js';
import { JOINTS, OUTFITS } from './people-body.js';

export const HEAD = 1, ARM_L = 2, ARM_R = 4, LEG_L = 8, LEG_R = 16;
// where each cut is on the rest-pose body, in body units: height of the cut, length of what comes off (the shader agrees)
export const CUT = { [HEAD]: { y: 1.50, len: .25 }, [ARM_L]: { y: 1.22, len: .47 }, [ARM_R]: { y: 1.22, len: .47 }, [LEG_L]: { y: .62, len: .62 }, [LEG_R]: { y: .62, len: .62 } };
const MOST = 2;
export const pieces = bits => (bits & 1) + (bits >> 1 & 1) + (bits >> 2 & 1) + (bits >> 3 & 1) + (bits >> 4 & 1);

// What this blow takes off p, added to p.cut; returns the new bits. blow: the damage of the whole blow; (dx, dz): the way it
// goes; h: height of the blow above the feet; how: 'explosion', 'bullet', 'tram', 'train', 'fast' (over 90 km/h), or anything else.
export function sever(p, blow, dx, dz, h, how, R = Math.random) {
  if (!p.dead || !limbsAllowed() || whole(p) || p.own?.frame) return 0;
  const had = p.cut || 0; let room = MOST - pieces(had); if (room <= 0) return 0;
  let cut = 0;
  const take = bit => { if (room > 0 && !((had | cut) & bit)) { cut |= bit; room--; } };
  // the side the blow comes from, as the person sees it
  const right = -(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) > 0, limb = () => R() < .5 ? (right ? ARM_R : ARM_L) : right ? LEG_R : LEG_L;
  if (how === 'explosion') {
    if (blow < 120) return 0;
    take(R() < .08 ? HEAD : limb());
    if (blow >= 150) { take(limb()); if (pieces(cut) < 2) take(right ? (cut & ARM_R ? LEG_R : ARM_R) : cut & ARM_L ? LEG_L : ARM_L); }
  } else if (how === 'bullet') { if (h / (p.scale || 1) > 1.5 && R() < .5) take(HEAD); }
  else if (how === 'tram' || how === 'train' || how === 'fast') { if (R() < 1 / 3) take(right ? LEG_R : LEG_L); }
  p.cut = had | cut; return cut;
}

// ---- the piece itself: the same person, drawn with everything else gathered into the cut (so the same skin, sleeve and
// shoe), on a row of its own of the people's table, and moved as two points: gravity, bounce, friction, the walls and the
// floor of its own level. Still, it sleeps; a vehicle, a foot or the floor going away wake it.
export const PIECES = [4, 8, 12];      // at once, by quality
const H = 1 / 60, G = 11, FAR = 60, FORGOTTEN = 180, MOVED = .03;
const thick = bit => bit === HEAD ? .11 : bit === ARM_L || bit === ARM_R ? .05 : .08;
export class Limbs {
  // data, stride: the people's table; base: the first of its PIECES[2] rows kept for the pieces
  constructor(ctx, dolls, data, stride, base) {
    this.ctx = ctx; this.dolls = dolls; this.data = data; this.stride = stride; this.n = 0; this.t = 0; this.born = 0; this.acc = 0; this.walls = []; this.movers = []; this.px = this.pz = 0; this.walk = 0;
    this.list = Array.from({ length: PIECES[2] }, (_, i) => ({ on: false, slot: base + i, row: data.subarray((base + i) * stride, (base + i + 1) * stride), x: new Float32Array(6), o: new Float32Array(6), floor: new Float32Array(2), at: new Float32Array(4), own: null, deep: false }));
    this.J = new Float32Array(39);
  }
  get cap() { return PIECES[Math.max(0, Math.min(2, this.ctx.quality ?? 1))]; }
  clear() { for (const q of this.list) q.on = false; this.n = 0; }
  // a place for a new piece: a free one, else that of the oldest nobody is looking at
  place() {
    let best = null, age = Infinity;
    if (this.n < this.cap) for (const q of this.list) if (!q.on) { this.n++; return q; }
    for (const q of this.list) { if (!q.on) continue; const k = q.born + (q.unseen > 0 ? 0 : 1e9); if (k < age) { age = k; best = q; } }
    return best;
  }
  // the pieces that have just come off p (bits), thrown the way the blow went
  spawn(p, bits, dx, dz, how) {
    const J = this.J, sex = OUTFITS[p.outfit]?.sex || 0, level = this.dolls.level(p), s = p.scale;
    if (p.rag) J.set(p.rag.x); else this.dolls.place(p, J);
    for (let bit = 1; bit <= LEG_R; bit <<= 1) {
      if (!(bits & bit)) continue;
      const q = this.place(); if (!q) return;
      const left = bit === ARM_L || bit === LEG_L, i = 3 * (bit === HEAD ? 4 : bit === ARM_L ? 2 : bit === ARM_R ? 3 : left ? 0 : 1), j = 3 * (bit === HEAD ? 4 : bit === ARM_L ? 5 : bit === ARM_R ? 6 : left ? 9 : 10);
      let ux, uy, uz;
      if (bit === HEAD) { ux = J[12] - (J[6] + J[9]) / 2; uy = J[13] - (J[7] + J[10]) / 2; uz = J[14] - (J[8] + J[11]) / 2; }
      else { ux = J[j] - J[i]; uy = J[j+1] - J[i+1]; uz = J[j+2] - J[i+2]; }
      const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      const len = CUT[bit].len * s, along = bit === HEAD ? -len * .6 : bit === ARM_L || bit === ARM_R ? .2 * s : .28 * s;
      const x = q.x, o = q.o, r = thick(bit) * s;
      x[0] = J[i] + ux * along; x[1] = Math.max(r, J[i+1] + uy * along); x[2] = J[i+2] + uz * along;
      x[3] = x[0] + ux * len; x[4] = Math.max(r, x[1] + uy * len); x[5] = x[2] + uz * len;
      x[1] += level; x[4] += level;
      const throwN = how === 'explosion' ? 3.5 : how === 'bullet' ? 1.6 : 4.5, up = how === 'explosion' ? 3 : 2;
      for (let k = 0; k < 2; k++) { const a = k * 3; o[a] = x[a] - (dx * throwN + (Math.random() - .5) * 1.5) * H; o[a+1] = x[a+1] - (up + Math.random() * 1.2) * H; o[a+2] = x[a+2] - (dz * throwN + (Math.random() - .5) * 1.5) * H; }
      q.on = true; q.bit = bit; q.len = len; q.r = r; q.born = ++this.born; q.t = 0; q.quiet = 0; q.asleep = false; q.unseen = 0; q.check = 0; q.own = p.own?.floor ? p.own : null; q.owner = p; q.deep = !!p.deep;
      q.outfit = p.outfit; q.scale = s; q.build = p.row[ROW.build]; q.sex = sex; q.floor[0] = q.floor[1] = level; q.at.fill(NaN);
      // the person's own row, standing straight and still, told to draw this piece alone
      const row = q.row; row.set(p.row); row.fill(0, 20, 59); row[ROW.walk] = 0; row[ROW.run] = 0; row[ROW.fade] = 1; row[ROW.stride] = -(32 + bit);
    }
  }
  floorAt(q, x, z, y) { if (q.own) return q.own.floor(x, z, q.owner) || 0; const f = this.ctx.geo.floor?.(x, z, y); return f || 0; }
  // the floor under each end, asked again only when that end has moved
  floors(q, force) {
    for (let k = 0; k < 2; k++) {
      const x = q.x[k*3], z = q.x[k*3+2];
      if (!force && Math.abs(x - q.at[k*2]) < MOVED && Math.abs(z - q.at[k*2+1]) < MOVED) continue;
      q.at[k*2] = x; q.at[k*2+1] = z; q.floor[k] = this.floorAt(q, x, z, q.x[k*3+1] + q.r);
    }
  }
  step(q) {
    const x = q.x, o = q.o, r = q.r;
    for (let i = 0; i < 6; i++) { const v = x[i] - o[i]; o[i] = x[i]; x[i] += v * .995 - (i % 3 === 1 ? G * H * H : 0); }
    const dx = x[3] - x[0], dy = x[4] - x[1], dz = x[5] - x[2], d = Math.hypot(dx, dy, dz) || 1, k = (d - q.len) / d / 2;
    x[0] += dx * k; x[1] += dy * k; x[2] += dz * k; x[3] -= dx * k; x[4] -= dy * k; x[5] -= dz * k;
    this.floors(q);
    const walls = this.ctx.geo.walls?.near(x[0], x[2], 1.5);
    let grounded = false;
    for (let e = 0; e < 2; e++) {
      const j = e * 3;
      if (walls) for (const w of walls) {
        if (w.off || !spans(w, x[j+1])) continue;
        const ex = w.b[0] - w.a[0], ez = w.b[1] - w.a[1], t = Math.max(0, Math.min(1, ((x[j] - w.a[0]) * ex + (x[j+2] - w.a[1]) * ez) / (ex * ex + ez * ez || 1)));
        const nx = x[j] - w.a[0] - ex * t, nz = x[j+2] - w.a[1] - ez * t, n = Math.hypot(nx, nz);
        if (n < r && n > 1e-5) { const push = (r - n) / n; x[j] += nx * push; x[j+2] += nz * push; o[j] += (x[j] - o[j]) * .6; o[j+2] += (x[j+2] - o[j+2]) * .6; }
      }
      const low = q.floor[e] + r;
      if (x[j+1] < low) {
        const fall = o[j+1] - x[j+1]; x[j+1] = low; o[j+1] = low + (fall > .025 ? -fall * .25 : 0);      // a hard landing bounces
        o[j] += (x[j] - o[j]) * .18; o[j+2] += (x[j+2] - o[j+2]) * .18; grounded = true;
      }
    }
    const speed = Math.max(Math.hypot(x[0] - o[0], x[1] - o[1], x[2] - o[2]), Math.hypot(x[3] - o[3], x[4] - o[4], x[5] - o[5])) / H;
    q.quiet = grounded && speed < .12 ? q.quiet + H : 0; q.t += H;
    if (q.quiet > .35 || q.t > 3.8 && grounded) { q.asleep = true; o.set(x); this.floors(q, true); for (let e = 0; e < 2; e++) x[e*3+1] = Math.max(x[e*3+1], q.floor[e] + r); o.set(x); }
  }
  kick(q, vx, vy, vz) { q.asleep = false; q.t = 0; q.quiet = 0; for (let k = 0; k < 2; k++) { const a = k * 3; q.o[a] = q.x[a] - vx * H * (k ? 1.2 : .8); q.o[a+1] = q.x[a+1] - vy * H; q.o[a+2] = q.x[a+2] - vz * H * (k ? .8 : 1.2); } }
  // is a vehicle or a foot on it? (asleep or not)
  touched(q) {
    const x = q.x, mx = (x[0] + x[3]) / 2, mz = (x[2] + x[5]) / 2, y = x[1], P = this.ctx.player;
    if (P && this.ctx.mode === 'walk' && this.walk > .6 && Math.abs((P.floor || 0) - (y - q.r)) < .6 && Math.hypot(P.x - mx, P.z - mz) < .35) { this.kick(q, (mx - P.x) * 6, 1.1, (mz - P.z) * 6); return; }
    const near = this.ctx.movers?.near(mx, mz, 3, this.movers); if (!near) return;
    for (const m of near) {
      if (m.kind === 'ped' || Math.hypot(m.vx, m.vz) < .6 || y > 1.4 + q.floor[0]) continue;
      const c = Math.cos(m.yaw), s = Math.sin(m.yaw), dx = mx - m.x, dz = mz - m.z;
      if (Math.abs(c * dx - s * dz) < m.hw + q.r && Math.abs(s * dx + c * dz) < m.hl + q.r) { this.kick(q, m.vx * .7 + (Math.random() - .5), 1.4, m.vz * .7 + (Math.random() - .5)); return; }
    }
  }
  update(dt) {
    const P = this.ctx.player;
    if (P && dt > 0) { this.walk = Math.hypot(P.x - this.px, P.z - this.pz) / dt; this.px = P.x; this.pz = P.z; }
    if (!this.n) return;
    if (!limbsAllowed()) { this.clear(); return; }
    this.acc = Math.min(this.acc + dt, .1);
    let steps = 0; for (; this.acc >= H; this.acc -= H) steps++;
    for (const q of this.list) {
      if (!q.on) continue;
      for (let i = 0; i < steps && !q.asleep; i++) this.step(q);
      this.touched(q);
      // the floor taken from under it: it falls
      if (q.asleep && (q.check -= dt) <= 0) { q.check = .5; this.floors(q, true); if (q.x[1] - q.r - q.floor[0] > .05 && q.x[4] - q.r - q.floor[1] > .05) this.kick(q, 0, 0, 0); }
    }
  }
  // puts the pieces into the people's meshes (the city's, or those of who is below the street); (ox, oz): their origin
  draw(dt, view, under, ox, oz, eye, ahead) {
    if (!this.n) return;
    for (const q of this.list) {
      if (!q.on) continue;
      const x = q.x, dx = x[0] - eye.x, dz = x[2] - eye.z, d = Math.hypot(dx, dz), seen = d < 4 || d < FAR && (dx * ahead.x + dz * ahead.z) / d > .4;
      q.unseen = seen ? 0 : q.unseen + dt;
      if (q.unseen > FORGOTTEN || q.unseen > 0 && d > FAR) { q.on = false; this.n--; continue; }
      if (!seen) continue;
      this.pose(q, ox, oz);
      const v = q.deep ? under : view; v.put(v.lod[1][q.outfit], q.slot);
    }
  }
  // the row that puts the rest-pose cut on the first point and turns the part towards the second (the shader's own maths)
  pose(q, ox, oz) {
    const x = q.x, row = q.row, head = q.bit === HEAD, arm = q.bit === ARM_L || q.bit === ARM_R, J = JOINTS[q.sex];
    let ux = x[3] - x[0], uy = x[4] - x[1], uz = x[5] - x[2]; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
    const tilt = Math.acos(Math.max(-1, Math.min(1, head ? uy : -uy))), yaw = head ? Math.atan2(-ux, -uz) : Math.atan2(ux, uz);
    const side = q.bit === ARM_L || q.bit === LEG_L ? -1 : 1, jx = head ? 0 : side * (arm ? J.sh : J.hip) * q.build, jy = CUT[q.bit].y - .95, jz = head ? .012 : 0;
    const ct = Math.cos(tilt), st = Math.sin(tilt), y = ct * jy + st * jz + .95, z = -st * jy + ct * jz, c = Math.cos(yaw), s = Math.sin(yaw);
    row[ROW.x] = x[0] - (c * jx + s * z) * q.scale - ox; row[ROW.y] = x[1] - y * q.scale; row[ROW.z] = x[2] - (c * z - s * jx) * q.scale - oz;
    row[ROW.yaw] = yaw; row[ROW.tilt] = tilt;
  }
}
