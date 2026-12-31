// Life and death of the people of layers/people.js. Every blow takes health off in proportion to how hard it was; at zero
// they are dead: a limp body that stays where it fell, bleeds, can still be picked up and moved, and is only cleared once
// the player is far away. Somebody with a part to play (a barista, a clerk) is back at their post by then.
// Children and the immortal cannot be hurt, bleed or die (lib/protection.js): nothing here ever touches them.
import { ROW } from './people-shader.js';
import { goreShare, LOOK } from './gore.js';
import { spared, isChild } from './protection.js';
import { sever, HEAD, ARM_L, ARM_R, LEG_L, LEG_R } from './limbs.js';
import { SEVERED } from './ragdoll.js';
import { limbsAllowed } from './gore.js';

const FULL = 100, AGAIN = .35;          // seconds within which two reports of one blow count only once
const CORPSES = 30, AWAY = 45, ORPHAN = 60, FAR = 172;
// the two points of the body a stump lies between, and how far along from the first
const STUMP = [[HEAD, 2, 4, .6], [ARM_L, 2, 5, .65], [ARM_R, 3, 6, .65], [LEG_L, 0, 9, .7], [LEG_R, 1, 10, .7]];

export class Health {
  constructor(o) { Object.assign(this, o); this.corpses = []; this.clock = 0; this.slow = 0; this.burn = 0; this.watch = 0; }
  reset(p) { p.hp = FULL; p.dead = p.still = p.corpse = p.orphan = false; p.hurtAt = -9; p.hurtLast = 0; p.landing = 0; p.pools = 0; p.cut = p.spurts = 0; p.row[ROW.blood] = 0; p.poolX = p.poolZ = p.trailX = p.trailZ = 1e9; }
  forget(p) { if (!p.corpse) return; p.corpse = false; const i = this.corpses.indexOf(p); if (i >= 0) this.corpses.splice(i, 1); }
  // middle of the trunk: [x, height above the ground, z]
  trunk(p, out = this.t ||= [0, 0, 0]) {
    if (p.rag) { const x = p.rag.x; out[0] = (x[0] + x[6]) / 2; out[1] = (x[1] + x[7]) / 2; out[2] = (x[2] + x[8]) / 2; }
    else { out[0] = p.x; out[1] = p.state === 'fall' ? .18 : 1.1 * p.scale + p.y; out[2] = p.z; }
    out[1] += p.fl || 0; return out;
  }
  near(p) { const f = this.ctx.focus, h = p.home; return Math.hypot(p.x - f.x, p.z - f.z) < AWAY || !this.hiddenAt(p.x, p.z) || !!h && Math.hypot(h.x - f.x, h.z - f.z) < AWAY; }
  // amount of health; (dx, dz) the way the blow goes; h = its height above the feet; how 'fire' burns without blood
  hurt(p, amount, dx = 0, dz = 0, h = 1.2, how) {
    if (!p?.on || p.hidden || spared(p) || p.double || !(amount > 0)) return false;
    const blow = amount;
    // (one's own blows are each one, however fast)
    if (how !== 'fist' && this.clock - p.hurtAt < AGAIN) { if (amount <= p.hurtLast) return false; const more = amount - p.hurtLast; p.hurtLast = amount; amount = more; }
    else { p.hurtAt = this.clock; p.hurtLast = amount; }
    const floor = this.dolls.level(p), bleeds = how !== 'fire', t = this.trunk(p), y = p.state === 'fall' ? t[1] : floor + p.y + h * p.scale, x = p.state === 'fall' ? t[0] : p.x, z = p.state === 'fall' ? t[2] : p.z;
    // (in a train the drops fall through to the track: a stain on the floor of a car would hang there when it leaves)
    if (bleeds && amount > 5) {
      // a fist draws far less than a bullet, a car or a blast
      this.blood.spray(x, y, z, dx, dz, Math.min(1.6, amount / 28) * (how === 'fist' ? .45 : 1), p.own?.frame ? floor - 1.1 : floor, p.vx || 0, p.vz || 0, how !== 'explosion');
      this.stain(p, amount / (how === 'fist' ? 140 : 90));
      if (amount > 30) this.splash(p, x, y, z, dx, dz);
    }
    if (p.dead) { this.cut(p, blow, dx, dz, h, how); return true; }
    p.hp -= amount * (p.age === 2 ? 1.3 : 1);
    if (p.hp <= 0) { this.die(p, dx, dz); this.cut(p, blow, dx, dz, h, how); }
    else if (bleeds && p.hp < 60 && !p.own?.frame) this.blood.mark(x + (this.R() - .5) * .4, floor, z + (this.R() - .5) * .4, .16 + this.R() * .14);
    return true;
  }
  // a limb comes off (lib/limbs.js): the stump then spurts a few times
  cut(p, blow, dx, dz, h, how) {
    const bits = sever(p, blow, dx, dz, h, how, this.R); if (!bits) return 0;
    p.spurts = 4 + (this.R() < .5); p.spurtBits = bits; p.spurtT = 0; this.severed?.(p, bits, dx, dz, how);
    return bits;
  }
  // two seconds of spurts from the stumps, out from the body
  spurt(p, dt) {
    if ((p.spurtT -= dt) > 0) return; p.spurtT = .42; p.spurts--;
    const J = this.joints ||= new Float32Array(39); if (p.rag) J.set(p.rag.x); else this.dolls.place(p, J);
    const floor = this.dolls.level(p);
    for (const [bit, a, b, t] of STUMP) {
      if (!(p.spurtBits & bit)) continue;
      const i = a * 3, j = b * 3, dx = J[j] - J[i], dy = J[j+1] - J[i+1], dz = J[j+2] - J[i+2], l = Math.hypot(dx, dz) || 1;
      this.blood.spray(J[i] + dx * t, floor + J[i+1] + dy * t, J[i+2] + dz * t, dx / l, dz / l, .12 + .05 * p.spurts, floor);
    }
  }
  // «Sangue» turned down: everybody is whole again
  mend() { for (let i = 0; i < this.act.length; i++) { const p = this.act[i]; p.cut = p.spurts = 0; } }
  // a hard blow spatters whoever stands just beyond (three adults at most, never a child) and the side of a car
  splash(p, x, y, z, dx, dz) {
    if (!dx && !dz || !goreShare()) return;
    let n = 0;
    for (let i = 0; i < this.act.length && n < 3; i++) {
      const q = this.act[i], ax = q.x - x, az = q.z - z, d2 = ax * ax + az * az;
      if (q === p || q.hidden || spared(q) || d2 > 2.25 || ax * dx + az * dz <= .3 * Math.sqrt(d2) || Math.abs((q.fl || 0) - (p.fl || 0)) > 1) continue;
      this.stain(q, .15); n++;
    }
    this.ctx.vehiclePunch?.splash?.(x, y, z, dx, dz);
  }
  // clothes and skin redden, up to what the setting allows
  stain(p, more) { const share = goreShare(); if (share && !spared(p)) p.row[ROW.blood] = Math.min(LOOK.clothes, p.row[ROW.blood] + more * share); }
  die(p, dx, dz) {
    p.hp = 0; if (p.react) { p.react = null; p.row[58] = 0; } p.angry = null; p.ejected = p.double = false; p.look = null; p.lookT = p.jolt = 0; p.fleeT = 0;
    if (p.state !== 'fall') this.knock(p, dx * 1.6, dz * 1.6, 0, { h: 1.5, spread: .5, base: .15, up: .2 });
    else if (p.up) { p.up = null; if (this.dolls.start(p, 0, 0, { h: .5, spread: .5, base: 0 })) p.rag.lying = true; else p.t = 0; }
    if (p.state !== 'fall') return;
    p.dead = true; p.deadAt = this.clock; this.flag(p, this.PART.phone, 0); this.nocrowd(p); p.corpse = true; this.corpses.push(p); this.stats.killed++;
    this.scare(10); this.panic(p.x, p.z, 8, 4);
  }
  // somebody thrown by hand is hurt as they come down
  landing(p) { if (p.landing && !p.held && p.rag.t > .35) { const n = p.landing; p.landing = 0; this.hurt(p, n, 0, 0, .3); } }
  // the dead one of a script is put back where they work, as they were
  revive(p) {
    const h = p.home; this.forget(p); this.dolls.stop(p); this.reset(p); p.x = h.x; p.z = h.z; p.yaw = h.yaw; p.up = null; p.roll = 0; p.vx = p.vz = 0; p.pose.set(h.base); this.resume(p); this.movers.update(p);
  }
  // pools under the dead at rest, marks behind bodies dragged along, drops from those carried
  bleed(p) {
    const t = this.trunk(p), floor = this.dolls.level(p), low = t[1] - floor < .5;
    if (!low) { if (p.held && this.R() < .12) this.blood.drop(t[0] + (this.R() - .5) * .3, t[1] - .12, t[2] + (this.R() - .5) * .3, 0, 0, 0, floor, .012); p.trailX = 1e9; return; }
    const still = p.still || p.up;
    if (still) {
      // it wells up for a while, spreading; moved elsewhere, it begins again there
      if (Math.hypot(t[0] - p.poolX, t[2] - p.poolZ) > .8) { p.poolX = t[0]; p.poolZ = t[2]; if (p.pools > 100) p.pools = 100; }
      if (p.pools < (p.dead ? 300 : p.hp < 65 ? 80 : 0)) { p.pools++; this.blood.pool(p.poolX + (this.R() - .5) * .3, floor, p.poolZ + (this.R() - .5) * .3, p.dead ? .0075 : .004); }
      p.trailX = t[0]; p.trailZ = t[2]; return;
    }
    const dx = t[0] - p.trailX, dz = t[2] - p.trailZ, d = Math.hypot(dx, dz);
    if (d > 2) { p.trailX = t[0]; p.trailZ = t[2]; return; }
    if (d < .3 || p.hp > 60) return;
    this.blood.mark((t[0] + p.trailX) / 2, floor, (t[2] + p.trailZ) / 2, .24 + this.R() * .1, d + .22, Math.atan2(dx, dz), 3); p.trailX = t[0]; p.trailZ = t[2];
  }
  update(dt) {
    this.clock += dt;
    if (!limbsAllowed()) { if (this.hadCuts) { this.mend(); this.hadCuts = false; } } else this.hadCuts = true;
    for (let i = 0; i < this.act.length; i++) { const p = this.act[i]; if (p.spurts > 0 && !p.hidden) this.spurt(p, dt); }
    if ((this.slow -= dt) <= 0) {
      this.slow = .1;
      for (const p of this.act) {
        if (p.hp >= 100 || p.hidden || p.own?.frame) continue;
        if (p.state === 'fall') this.bleed(p);
        // somebody badly hurt drips as they go
        else if (p.hp < 75 && !isChild(p) && this.R() < (75 - p.hp) / 260) this.blood.drop(p.x + (this.R() - .5) * .25, (p.fl || 0) + p.y + (.8 + this.R() * .6) * p.scale, p.z + (this.R() - .5) * .25, 0, 0, 0, p.fl || 0, .011, 1);
      }
    }
    // standing in the flames
    if ((this.burn -= dt) <= 0) {
      this.burn = .5; const fires = this.ctx.fire?.fires;
      if (fires?.length) { for (const f of fires) if (f.I >= .25) { this.ctx.people?.wake?.(f.x, f.z, f.r + .6); this.ctx.people?.wakeLight?.(f.x,f.z,f.r+.6,f.y); } for (const p of this.act) for (const f of fires) { if (f.I < .25 || Math.abs(p.x - f.x) > f.r + .6 || Math.abs(p.z - f.z) > f.r + .6 || Math.hypot(p.x - f.x, p.z - f.z) > f.r + .4) continue; this.hurt(p, 12 * f.I, 0, 0, 1, 'fire'); if (!p.dead && !isChild(p)) this.flee(p, f.x, f.z, 3, 3.6); break; } }
    }
    if ((this.watch -= dt) > 0) return; this.watch = .6;
    const f = this.ctx.focus;
    for (let i = this.corpses.length - 1; i >= 0; i--) {
      const p = this.corpses[i]; if (p.held) continue;
      // whoever walks by a body that has just fallen runs from it
      if (this.clock - p.deadAt < 60) for (const q of this.act) if (q.fleeT <= 0 && q.crowd && Math.abs(q.x - p.x) < 7 && Math.abs(q.z - p.z) < 7) this.flee(q, p.x, p.z, 2.5 + this.R() * 2, 3.4);
      const d = Math.hypot(p.x - f.x, p.z - f.z);
      if (p.script && p.home && !p.orphan) { if (!this.near(p) && this.hiddenAt(p.home.x, p.home.z)) this.revive(p); }
      else if (d > FAR || (p.orphan || this.corpses.length > CORPSES) && d > ORPHAN && this.hiddenAt(p.x, p.z)) this.drop(p);
    }
  }
}
