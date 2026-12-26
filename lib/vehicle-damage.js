// The four panels of a vehicle absorb impact energy separately and remember where they were hit. The shared
// damage value also drives handling, regardless of which panel was struck. What comes off, burns or explodes is
// shown by lib/vehicle-fx.js, which registers itself in `hooks`.
import { LOST } from './vehicles.js';
import { isProtected } from './protected.js';
export const hooks = { lose: null, ignite: null, glass: null };
export const FIRE = .97;                     // from here on the engine burns

// tear a piece off, once; (x, z) is where the blow came from
const NEEDS = { [LOST.HOOD]: 25, [LOST.BOOT]: 26, [LOST.MIRROR_L]: 27, [LOST.MIRROR_R]: 27, [LOST.ROOF]: 28 };      // vehicles without that piece keep it
export function lose(v, bit, speed = 5) { if (v.t.two || v.missing & bit || NEEDS[bit] && (v.model || !v.t.has?.has(NEEDS[bit])) || bit >= LOST.WHEEL_FL && v.model) return false; v.missing = (v.missing || 0) | bit; hooks.lose?.(v, bit, speed); return true; }

// Poles, trees, furniture and what lies in the street hurt a third as much as a wall or another vehicle
export const STREET = 1 / 3;
export function damageVehicle(v, speed, x, z, scale = 1) {
  if (!v?.t || v.burnt || speed <= 3 || !Number.isFinite(speed)) return;
  const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw);
  const lx = dx * c - dz * s, lz = dx * s + dz * c;
  const p = v.panels ||= new Float32Array(4), q = v.dents ||= new Float32Array(4); // front, rear, left, right; where along that side
  const side = Math.abs(lx) / Math.max(.25, v.hw), end = Math.abs(lz) / Math.max(.4, v.hl);
  const amount = Math.min(.5, (speed - 3) * .03 * scale * Math.min(1.2, Math.sqrt(1500 / (v.t.mass || 1500)))), index = end >= side ? lz < 0 ? 0 : 1 : lx < 0 ? 2 : 3;
  const bend = (i, a) => { const at = i < 2 ? Math.max(-v.hw, Math.min(v.hw, lx)) : Math.max(-v.hl, Math.min(v.hl, lz)); q[i] += (at - q[i]) * (p[i] < .02 ? 1 : a / (a + p[i])); p[i] = Math.min(1, p[i] + a); };
  const was = p[index]; bend(index, amount);
  if (side > .45 && end > .45) bend(index < 2 ? lx < 0 ? 2 : 3 : lz < 0 ? 0 : 1, amount * .45);
  v.dmg = Math.min(1, (v.dmg || 0) + amount * .36 * (index === 0 ? 1.12 : 1));
  if (was < .34 && p[index] >= .34) hooks.glass?.(v, index);
  if (!v.t.two && speed > 9) {             // pieces hang on until a blow is hard enough or the panel is crumpled anyway
    const hard = (i, at) => p[i] > at + .14 || (speed * scale > 18 && index === i);
    if (hard(0, .5)) lose(v, LOST.BUMPF, speed); if (hard(1, .5)) lose(v, LOST.BUMPR, speed);
    if (index > 1) { if (hard(index, .55) && lz > -1.4 && lz < 1) lose(v, index === 2 ? LOST.DOOR_L : LOST.DOOR_R, speed); if (p[index] > .25) lose(v, lz < 0 ? index === 2 ? LOST.HUB_FL : LOST.HUB_FR : index === 2 ? LOST.HUB_RL : LOST.HUB_RR, speed); }
    else if (p[index] > .4 && side > .4) lose(v, index ? lx < 0 ? LOST.HUB_RL : LOST.HUB_RR : lx < 0 ? LOST.HUB_FL : LOST.HUB_FR, speed);
    if (hard(0, .6)) lose(v, LOST.HOOD, speed); if (hard(1, .6)) lose(v, LOST.BOOT, speed);
    if (index > 1 && p[index] > .2 && lz > -1.6 && lz < .4) lose(v, index === 2 ? LOST.MIRROR_L : LOST.MIRROR_R, speed);
    // a wheel only goes in a really violent side blow on a side already wrecked; more than one can go, each to a blow like that
    if (speed * scale > 24 && p[index] > .95 && side > .5) lose(v, lz < 0 ? lx < 0 ? LOST.WHEEL_FL : LOST.WHEEL_FR : lx < 0 ? LOST.WHEEL_RL : LOST.WHEEL_RR, speed);
    if (speed > 22 && p[index] > .85) lose(v, LOST.ROOF, speed);
  }
  if (v.dmg >= FIRE && !v.t.two && v.fire === undefined && !isProtected(v.x, v.z)) { v.fire = 0; hooks.ignite?.(v); }
}

// A vertical impact needs its own local dent; side panels alone cannot deform a roof.
export function damageRoof(v, momentum, x, z) {
  if (!v?.t || v.t.two || v.burnt || !Number.isFinite(momentum) || momentum < 80) return;
  const dx=x-v.x, dz=z-v.z, c=Math.cos(v.yaw), s=Math.sin(v.yaw);
  const lx=Math.max(-v.hw,Math.min(v.hw,dx*c-dz*s)), lz=Math.max(-v.hl,Math.min(v.hl,dx*s+dz*c));
  const amount=Math.min(.4, (momentum-80)/1600), dent=v.topDent ||= { x:lx, z:lz, depth:0 };
  const blend=amount/(dent.depth+amount || 1); dent.x += (lx-dent.x)*blend; dent.z += (lz-dent.z)*blend; dent.depth=Math.min(.6,dent.depth+amount);
}

// A bare fist: the panel gives a little where it lands, up to a limit. No pieces come off and nothing catches fire.
export function tapVehicle(v, x, z) {
  if (!v?.t || v.burnt) return;
  const dx = x - v.x, dz = z - v.z, c = Math.cos(v.yaw), s = Math.sin(v.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c;
  const p = v.panels ||= new Float32Array(4), q = v.dents ||= new Float32Array(4);
  const i = Math.abs(lz) / Math.max(.4, v.hl) >= Math.abs(lx) / Math.max(.25, v.hw) ? lz < 0 ? 0 : 1 : lx < 0 ? 2 : 3;
  const a = Math.min(.06 * Math.min(1, Math.sqrt(1500 / (v.t.mass || 1500))), Math.max(0, .45 - p[i])), at = i < 2 ? Math.max(-v.hw, Math.min(v.hw, lx)) : Math.max(-v.hl, Math.min(v.hl, lz));
  if (a > 0) { q[i] += (at - q[i]) * (p[i] < .02 ? 1 : a / (a + p[i])); p[i] += a; }
  if ((v.dmg || 0) < .5) v.dmg = Math.min(.5, (v.dmg || 0) + .008);
}

export const engineHealth = v => v.burnt ? 0 : Math.max(.08, 1 - Math.max(v.dmg || 0, (v.panels?.[0] || 0) * .85));
// The same bend as in the shader (lib/vehicles.js): does the lamp on this side (-1 left, 1 right, 0 middle) still work?
const lampOk = (v, rear, side) => { if (v.burnt || side && v.missing & (rear ? side < 0 ? 1024 : 2048 : side < 0 ? 256 : 512)) return false; const p = v.panels; if (!p) return true; const d = p[rear], o = v.dents?.[rear] || 0, w = (side * v.t.lampX - o) / (.45 + .55 * d), i = side < 0 ? 2 : 3, e = p[i], u = ((rear ? 1 : -1) * v.hl - (v.dents?.[i] || 0)) / (.45 + .85 * e); return d * (.2 + .8 * Math.exp(-w * w)) + (side ? e * Math.exp(-u * u) : 0) < .42; };
export const frontLights = (v, side = 0) => side ? lampOk(v, 0, side) : lampOk(v, 0, -1) || lampOk(v, 0, 1);
export const rearLights = (v, side = 0) => side ? lampOk(v, 1, side) : lampOk(v, 1, -1) || lampOk(v, 1, 1);

export function repairVehicle(v) {
  v.lostWheel = false;
  if (v.burnt) return;
  v.dmg = 0; v.missing = 0; v.noWheel = 0; v.punctured = 0; v.fire = undefined; v.tip = null; v.panels?.fill(0); v.dents?.fill(0); v.topDent = null;
}
