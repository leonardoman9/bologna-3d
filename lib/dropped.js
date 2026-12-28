// What falls from somebody who is knocked down: bag, handbag, phone, camera, cup, hat, suitcase. Each flies, bounces and
// comes to rest; feet and wheels push it about. Its owner comes back for it (layers/people.js).
import * as THREE from 'three';
import { umbrellaGeometry, UMBRELLA_COLORS } from './umbrella-geo.js';

const MAX = 48, mat = c => new THREE.MeshLambertMaterial({ color: c });
const box = (w, h, d, c, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };
const cyl = (r, h, c, y = 0, r2 = r) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, h, 12), mat(c)); m.position.y = y; return m; };
const dome = (r, c, sy) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(c)); m.scale.y = sy; return m; };
// name of the part (PART in lib/people-body.js) -> [half height, the shape around its middle]
const SHAPES = {
  umbrella: [.45, (c = 0) => [new THREE.Mesh(umbrellaGeometry(), new THREE.MeshLambertMaterial({ color: UMBRELLA_COLORS[c], vertexColors: true, side: THREE.DoubleSide }))]],
  shopping: [.17, () => [box(.28, .3, .13, '#d9c49a', 0, -.02), box(.14, .015, .015, '#6b4a2a', 0, .16), box(.015, .06, .015, '#6b4a2a', -.07, .14), box(.015, .06, .015, '#6b4a2a', .07, .14)]],
  handbag: [.11, () => [box(.3, .2, .1, '#5a2b23'), box(.2, .015, .015, '#3a1a14', 0, .17), box(.015, .08, .015, '#3a1a14', -.1, .13), box(.015, .08, .015, '#3a1a14', .1, .13)]],
  phone: [.006, () => [box(.072, .009, .148, '#15161a'), box(.062, .002, .13, '#5d86b5', 0, .006)]],
  camera: [.045, () => [box(.13, .09, .07, '#22242a'), box(.06, .06, .05, '#111216', 0, 0, .055)]],
  drink: [.065, () => [cyl(.034, .13, '#f1ede4', 0, .027), cyl(.036, .012, '#3a2a1e', .07)]],
  cap: [.035, () => [dome(.11, '#2f4a6a', .7), box(.12, .012, .09, '#2f4a6a', 0, .005, .13)]],
  sunhat: [.04, () => [cyl(.19, .012, '#d8c089', -.03), dome(.11, '#d8c089', .8)]],
  trolley: [.28, () => [box(.36, .52, .22, '#3a5a78'), box(.02, .25, .02, '#2a2c2e', -.09, .38), box(.02, .25, .02, '#2a2c2e', .09, .38), box(.2, .025, .025, '#2a2c2e', 0, .5)]],
};
export const DROPPABLE = ['shopping', 'handbag', 'phone', 'camera', 'drink', 'cap', 'sunhat'];

export class Dropped {
  constructor(ctx) { this.ctx = ctx; this.items = []; this.near = []; }
  ground(x, z, y) { return this.ctx.geo.floor?.(x, z, y) || 0; }      // flat: the terrain lifts the mesh itself (lib/terrain.js); y: the floor under that height
  // from (x, z), `y` above the ground there, thrown with the blow (vx, vz)
  drop(kind, x, y, z, vx, vz, look) {
    const S = SHAPES[kind]; if (!S) return null;
    if (this.items.length >= MAX) this.remove(this.items[0]);
    const g = new THREE.Group(); g.add(...S[1](look)); g.rotation.order = 'YXZ'; const r = Math.random;
    const it = { kind, g, lie: kind === 'umbrella' ? 1.02 : 0, h: S[0], x, z, y: this.ground(x, z) + y, vx: vx * .45 + (r() - .5) * 1.8, vy: 1.2 + r() * 1.6, vz: vz * .45 + (r() - .5) * 1.8, yaw: r() * 6.28, spin: (r() - .5) * 9, tilt: 0, roll: (r() - .5) * 8, age: 0, rest: false };
    g.traverse(o => { o.layers.enable(2); if (o.isMesh) o.renderOrder = 815; });      // (seen below the street too)
    this.ctx.scene.add(g); this.items.push(it); this.place(it); return it;
  }
  place(it) { it.g.position.set(it.x, it.y, it.z); it.g.rotation.set(it.tilt, it.yaw, 0); }
  remove(it) { const i = this.items.indexOf(it); if (i < 0) return; this.items.splice(i, 1); it.gone = true; it.g.removeFromParent(); it.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
  update(dt) {
    const P = this.ctx.player, near = this.near, movers = this.ctx.movers;
    for (let ii = 0; ii < this.items.length; ii++) {
      const it = this.items[ii];
      if (it.held) continue;      // in the player's hands (layers/carry.js)
      it.age += dt;
      // feet and wheels
      if (this.ctx.mode === 'walk' && !this.ctx.driver) { const dx = it.x - P.x, dz = it.z - P.z, d = Math.hypot(dx, dz); if (d < .38 && d > .01 && (P.speed || 0) > .3) { const k = Math.max(1.2, P.speed) / d; it.vx = dx * k; it.vz = dz * k; it.vy = .9; it.rest = false; it.spin = 6; } }
      if (movers) { const ms = movers.near(it.x, it.z, 3, near); for (let mi = 0; mi < ms.length; mi++) { const m = ms[mi]; if (m.kind === 'ped') continue; const s = Math.hypot(m.vx || 0, m.vz || 0); if (s > 1 && Math.hypot(m.x - it.x, m.z - it.z) < 1.1) { it.vx = m.vx * 1.1; it.vz = m.vz * 1.1; it.vy = 1.5; it.rest = false; it.spin = 9; } } }
      if (it.rest) continue;
      it.vy -= 9.81 * dt; const x = it.x + it.vx * dt, z = it.z + it.vz * dt;
      if (!this.ctx.geo.free || this.ctx.geo.free(x, z, .08, false, it.y)) { it.x = x; it.z = z; } else { it.vx *= -.3; it.vz *= -.3; }
      it.y += it.vy * dt; it.yaw += it.spin * dt; it.tilt += it.roll * dt;
      const floor = this.ground(it.x, it.z, it.y - it.h) + it.h;
      if (it.y <= floor) {
        it.y = floor; if (it.vy < -1.4) { it.vy *= -.28; } else it.vy = 0;
        const k = Math.exp(-dt * 9); it.vx *= k; it.vz *= k; it.spin *= k; it.roll = 0; const L = it.lie; let flat;
        if (L) { const a1 = L + Math.round((it.tilt - L) / 6.2832) * 6.2832, a2 = -L + Math.round((it.tilt + L) / 6.2832) * 6.2832; flat = Math.abs(a1 - it.tilt) <= Math.abs(a2 - it.tilt) ? a1 : a2; }
        else flat = Math.round(it.tilt / Math.PI) * Math.PI;
        it.tilt += (flat - it.tilt) * Math.min(1, dt * 14);      // it lies flat
        if (Math.hypot(it.vx, it.vz) < .08 && !it.vy && Math.abs(flat - it.tilt) < .03) { it.rest = true; it.tilt = L ? flat : 0; }
      }
      this.place(it);
    }
  }
}
