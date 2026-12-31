// What is being eaten, drunk or smoked while something else carries the player: where that is allowed, and the thing in the
// hand of the player's own figure when a vehicle is seen from outside (lib/riders.js). The first-person hands are those of
// lib/food-view.js and lib/smoking-view.js, the same as on foot.
import * as THREE from 'three';
import { foodView } from './food-view.js';
import { F } from './riders.js';

const KINDS = new Set(['walk', 'seat', 'bus', 'tram']);
// on foot, sitting, aboard or at the controls of anything; not on the map, not in free fall or laid out on the ground
export function canConsume(ctx) {
  const d = ctx.driver; return ctx.mode === 'walk' && (!d || KINDS.has(d.kind) || d === ctx.traffic?.driving?.api);
}

export function heldConsumable(ctx) {
  const root = new THREE.Group(), carrier = new THREE.Group(), view = foodView(carrier), at = [0, 0, 0];
  root.visible = false; ctx.scene.add(root);
  const mat = (color, o) => { const m = new THREE.MeshStandardMaterial({ color, roughness: .85, ...o }); m.userData.noTerrain = true; return m; };
  // something to smoke, lying along -z from the fingers: card filter, paper, ember
  const stick = new THREE.Group(), rod = (r0, r1, len, z, m) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, len, 8), m); q.rotation.x = -Math.PI / 2; q.position.z = z; stick.add(q); return q; };
  rod(.006, .006, .03, .005, mat('#b88a55')); const paper = rod(.006, .008, .07, -.045, mat('#eee9da')); rod(.008, .007, .008, -.084, mat('#c24b19', { emissive: '#ff5a1c', emissiveIntensity: 1.2 }));
  root.add(stick);
  let id = null, step = -1, body = null, on = false, k = 0, side = 1;
  function thing(want, n) {
    if (want === id && n === step) return; if (body) root.remove(body); id = want; step = n; body = null;
    if (!id) return; view.show(id, n); body = carrier.children[0].children[0]; root.add(body);
  }
  return {
    hide() { root.visible = false; on = false; },
    get position() { return root.visible ? root.position : null; },
    // move the figure's free hand (before the limbs are solved): at rest before the chest, up to the mouth for a bite or a puff
    hand(f, s) {
      const food = ctx.food?.held, smoke = !food && !!ctx.tobacco?.smoking; on = !!(food || smoke); if (!on) return;
      side = ctx.phone?.isOpen ? -1 : 1; k = food ? ctx.food.lift : ctx.tobacco.puff;
      thing(food || null, food ? ctx.food.step : 0); stick.visible = smoke; if (smoke) paper.scale.x = paper.scale.z = ctx.tobacco.kind === 'cig' ? 1 : 1.5;
      const p = f[F.pitch], c = Math.cos(f[F.yaw]), n = Math.sin(f[F.yaw]), mx = .03 * side * s, my = (.6 * Math.cos(p) + .17 * Math.sin(p)) * s, mz = (.6 * Math.sin(p) - .17 * Math.cos(p)) * s;
      const X = .15 * side * s, Y = .24 * s, Z = -.3 * s, x = X + (mx - X) * k, y = Y + (my - Y) * k, z = Z + (mz - Z) * k, i = side > 0 ? F.hR : F.hL;
      f[i] = f[F.x] + c * x + n * z; f[i+1] = f[F.y] + y; f[i+2] = f[F.z] - n * x + c * z;
    },
    // put the thing where that hand is, in the world (riders: lib/riders.js, v: the vehicle, f: the figure just posed)
    place(riders, v, f, s) {
      if (!on) return; const i = side > 0 ? F.hR : F.hL, q = riders.local(v, f[i], f[i+1], f[i+2], f[F.hold], at), geo = ctx.geo;
      root.position.set(q[0], q[1] + .03 * s + (geo.height ? geo.height(v.x, v.z) : 0) + geo.vfloor(v, v.x, v.z) + (v.rig ? v.gy || 0 : 0), q[2]);
      root.rotation.set(id ? .9 * k : 0, v.yaw + f[F.yaw], 0, 'YXZ'); root.scale.setScalar(s); root.visible = true;
    },
  };
}
