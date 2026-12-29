// Glass gives way to a fist: any pane, anywhere (lib/punch-hit.js already tells glass from the rest). Two kinds: a shop window
// painted on a facade gets a ragged black hole laid over it (there is nothing behind a painting); a real pane (the venues)
// is taken out of its mesh. Shards fall either way. Layers that care listen for bus 'glass' {x, y, z} (a door may now be
// walked through, lib/luoghi-kit.js). What was broken comes back far behind one's back (layers/mend.js).
import * as THREE from 'three';
import { Pieces } from './debris-pieces.js';
import { prewarmLater } from './prewarm.js';
import { registeredOpeningAt } from './openings.js';
import { getActiveGeometry } from './breach-geometry.js';

// the look of a broken window: dark inside, teeth of glass left round the frame, a few cracks
function broken() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); let n = 7;
  const R = () => (n = (n * 16807) % 2147483647) / 2147483647;
  g.fillStyle = 'rgba(14,11,10,.93)'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = 'rgba(176,205,214,.55)'; g.strokeStyle = 'rgba(232,244,248,.85)'; g.lineWidth = 1.5;
  const edge = (t, d) => [[t, d], [256 - d, t], [256 - t, 256 - d], [d, 256 - t]];
  for (let side = 0; side < 4; side++) for (let t = 0; t < 256;) { const w = 14 + R() * 34, tip = edge(t + R() * w, 10 + R() * R() * 70)[side];
    g.beginPath(); g.moveTo(...edge(t, 0)[side]); g.lineTo(...tip); g.lineTo(...edge(t + w, 0)[side]); g.closePath(); g.fill(); g.stroke(); t += w; }
  g.lineWidth = 1; for (let i = 0; i < 14; i++) { let x = i % 2 ? R() * 256 : (R() < .5 ? 0 : 256), y = i % 2 ? (R() < .5 ? 0 : 256) : R() * 256; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 3; k++) g.lineTo(x += (128 - x) * R() * .35 + R() * 30 - 15, y += (128 - y) * R() * .35 + R() * 30 - 15); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function panes(ctx) {
  const done = [], shard = new THREE.Color(); let material = null, pieces = null;
  const R = Math.random, at = (A, i) => new THREE.Vector3().fromBufferAttribute(A, i);

  function shards(centre, w, h, n) {
    pieces ||= new Pieces(ctx, [30, 60, 90]);
    for (let i = 0; i < 26; i++) { const u = (R() - .5) * w, y = Math.max(.1, centre.y + (R() - .5) * h), side = R() < .7 ? 1 : -1;
      const s = pieces.add(centre.x - n.z * u + n.x * .08 * side, y, centre.z + n.x * u + n.z * .08 * side, R() * 6.3, .04 + R() * .11, .008, .03 + R() * .08, .05, shard.setHex(R() < .5 ? 0xb8d4dc : 0xdcebef), n.x * side * (.3 + R()), R() * .8, n.z * side * (.3 + R()));
      if (s) s.life = 40 + R() * 40; }
  }

  // ---- a painted window: its rectangle, from the same numbers the shader of the facade paints it with (lib/facade.js)
  function painted({ mesh, a, b, c, u, v }) {
    const g = mesh.geometry, P = g.attributes.position, U = g.attributes.aUv, I = g.attributes.aInfo, G = g.attributes.aGround;
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), q = [a, b, c].map(i => [U.getX(i), U.getY(i)]);
    const x = q[0][0] * (1 - u - v) + q[1][0] * u + q[2][0] * v, y = q[0][1] * (1 - u - v) + q[1][1] * u + q[2][1] * v;
    const kind = Math.floor(I.getY(a) + .5), w = I.getW(a), d1 = [q[1][0] - q[0][0], q[1][1] - q[0][1]], d2 = [q[2][0] - q[0][0], q[2][1] - q[0][1]], det = d1[0] * d2[1] - d2[0] * d1[1];
    const e1 = p[1].clone().sub(p[0]), e2 = p[2].clone().sub(p[0]), n = e1.clone().cross(e2).normalize(), eye = ctx.camera.position;
    if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    let corner;
    if ((kind === 9 || kind === 1 || kind === 2 || kind === 12) && w > .9 && Math.abs(det) > 1e-7) {
      const du = e1.clone().multiplyScalar(d2[1]).addScaledVector(e2, -d1[1]).divideScalar(det), dv = e2.clone().multiplyScalar(d1[0]).addScaledVector(e1, -d2[0]).divideScalar(det);
      const nine = kind === 9, mid = (nine ? 0 : Math.floor(x)) + .5, hw = (nine ? Math.min(w * .5 - .42, 1.45) : Math.min(1.05, w * .36)) / w, lo = nine ? .5 : .08, hi = nine ? 2.93 : 2.6;
      corner = (i, j) => p[0].clone().addScaledVector(du, mid + hw * i - q[0][0]).addScaledVector(dv, (j < 0 ? lo : hi) - q[0][1]);
    } else {      // glass of some other make: a hole the size of a fist and a bit more, round the blow
      const hit = p[0].clone().multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v), side = new THREE.Vector3(-n.z, 0, n.x).normalize();
      corner = (i, j) => hit.clone().addScaledVector(side, i * .45).setY(hit.y + j * .45);
    }
    const four = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)], centre = four[0].clone().add(four[2]).multiplyScalar(.5);
    if (done.some(o => o.centre.distanceTo(centre) < .5)) return null;
    const geo = new THREE.BufferGeometry(), pos = [], uv = [], order = [0, 1, 2, 0, 2, 3], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const k of order) { const s = four[k].clone().addScaledVector(n, .012); pos.push(s.x, s.y, s.z); uv.push(...UV[k]); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => [n.x, n.y, n.z]), 3));
    if (G) geo.setAttribute('aGround', new THREE.Float32BufferAttribute(new Array(6).fill(G.getX(a)), 1));
    material ||= new THREE.MeshLambertMaterial({ map: broken(), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const hole = new THREE.Mesh(geo, material); hole.userData.noPunch = true; hole.userData.loose = true; ctx.scene.add(hole);
    return { centre, n, w: four[0].distanceTo(four[1]), h: Math.abs(four[2].y - four[1].y), undo() { ctx.scene.remove(hole); geo.dispose(); } };
  }

  // ---- a real pane: the piece of the mesh that hangs together with the triangle struck
  function real({ mesh, a }) {
    const g = mesh.geometry, P = g.attributes.position, I = g.index?.array, count = I ? I.length : P.count, vert = k => I ? I[k] : k;
    const key = i => `${Math.round(P.getX(i) * 500)},${Math.round(P.getY(i) * 500)},${Math.round(P.getZ(i) * 500)}`;
    const up = new Map(), root = k => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
    const keys = []; for (let t = 0; t + 2 < count; t += 3) { const k = [key(vert(t)), key(vert(t + 1)), key(vert(t + 2))]; keys.push(k); for (const s of k) if (!up.has(s)) up.set(s, s); up.set(root(k[1]), root(k[0])); up.set(root(k[2]), root(k[0])); }
    const mine = root(key(a)), tris = [], box = new THREE.Box3();
    keys.forEach((k, t) => { if (root(k[0]) !== mine) return; tris.push(t * 3); for (let i = 0; i < 3; i++) box.expandByPoint(at(P, vert(t * 3 + i)).applyMatrix4(mesh.matrixWorld)); });
    const size = box.getSize(new THREE.Vector3()); if (!tris.length || Math.max(size.x, size.y, size.z) > 5) return null;      // not one pane: left alone
    const whole = g, cut = g.clone(), A = cut.attributes.position, first = vert(tris[0]);      // the geometry may be shared: cut a copy
    for (const t of tris) for (let i = 0; i < 3; i++) A.setXYZ(vert(t + i), A.getX(first), A.getY(first), A.getZ(first));
    mesh.geometry = cut;
    const n = size.x < size.z ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
    return { centre: box.getCenter(new THREE.Vector3()), n, w: Math.hypot(size.x, size.z), h: size.y, undo() { mesh.geometry = whole; cut.dispose(); mesh.dispatchEvent({ type: 'towergeometrychanged' }); } };
  }

  // ---- glass that is part of a wall or a guard rail (the stations): it cracks and breaks where struck, and what it closes stays closed
  function patch({ mesh, a, b, c, u, v }) {
    const g = mesh.geometry, P = g.attributes.position, G = g.attributes.aGround;
    const p = [a, b, c].map(i => at(P, i).applyMatrix4(mesh.matrixWorld)), n = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0])).normalize(), eye = ctx.camera.position;
    if (n.x * (eye.x - p[0].x) + n.z * (eye.z - p[0].z) < 0) n.negate();
    const centre = p[0].clone().multiplyScalar(1 - u - v).addScaledVector(p[1], u).addScaledVector(p[2], v), side = new THREE.Vector3(-n.z, 0, n.x).normalize();
    if (done.some(o => o.centre.distanceTo(centre) < .5)) return null;
    const geo = new THREE.BufferGeometry(), pos = [], uv = [], UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const k of [0, 1, 2, 0, 2, 3]) { const s = centre.clone().addScaledVector(side, (UV[k][0] - .5) * .9).addScaledVector(n, .02); s.y += (UV[k][1] - .5) * .9; pos.push(s.x, s.y, s.z); uv.push(...UV[k]); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 2, 3, 4, 5].flatMap(() => [n.x, n.y, n.z]), 3));
    if (G) geo.setAttribute('aGround', new THREE.Float32BufferAttribute(new Array(6).fill(G.getX(a)), 1));
    material ||= new THREE.MeshLambertMaterial({ map: broken(), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const hole = new THREE.Mesh(geo, material); hole.userData.noPunch = true; hole.userData.loose = true;
    hole.layers.mask = mesh.layers.mask; hole.renderOrder = mesh.renderOrder + .1; hole.frustumCulled = mesh.frustumCulled; ctx.scene.add(hole);
    return { centre, n, w: .9, h: .9, undo() { ctx.scene.remove(hole); geo.dispose(); } };
  }

  (ctx.menders ||= []).push(far => { if (!done.length || !done.every(o => far(o.centre.x, o.centre.z))) return; for (const o of done.reverse()) o.undo(); done.length = 0; });
  // a punched pane leaves a jagged hole: its material and texture are made only when needed, so warm them in the background
  prewarmLater(ctx, () => {
    material ||= new THREE.MeshLambertMaterial({ map: broken(), transparent: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 });
    const g = new THREE.PlaneGeometry(.3, .3); g.setAttribute('aGround', new THREE.Float32BufferAttribute([0, 0, 0, 0], 1));
    return new THREE.Mesh(g, material);
  }, 5600);

  return ctx.panes = {
    get count() { return done.length; },
    // hit: what punchSurface found (lib/punch-hit.js)
    punch(hit) {
      if (hit?.what === 'indoor') ctx.indoorProps?.punch(hit, ctx.blowPower);
      const t = hit?.tri; if (!t || t.mesh.parent?.name === 'breach') return false;
      const m = t.mesh.material, kit = m?.userData?.kitGlass && t.mesh.geometry.attributes.aInfo && Math.round(t.mesh.geometry.attributes.aInfo.getY(t.a)) === m.userData.kitGlass;
      if (hit.surface !== 'glass' && !kit) return false;
      // if a registered breach opening already removed this pane, do not paint a fake broken panel over
      // the real hole; only the shards and the sound are still played
      const geo = getActiveGeometry(ctx);
      if (geo) {
        const P = t.mesh.geometry.attributes.position; let x = hit.x, y = hit.y, z = hit.z;
        if (x == null || y == null || z == null) {
          const u = t.u ?? 0, v = t.v ?? 0, w = 1 - u - v, va = new THREE.Vector3().fromBufferAttribute(P, t.a).multiplyScalar(w).addScaledVector(new THREE.Vector3().fromBufferAttribute(P, t.b), u).addScaledVector(new THREE.Vector3().fromBufferAttribute(P, t.c), v).applyMatrix4(t.mesh.matrixWorld);
          x = va.x; y = va.y; z = va.z;
        }
        if (registeredOpeningAt(t.mesh, x, y, z)) {
          const n = new THREE.Vector3(0, 0, 1), c = new THREE.Vector3(x, y, z);
          shards(c, .9, .9, n); ctx.audio?.play?.('glass', 1, { x, z });
          ctx.bus?.emit('glass', { x, y, z }); return true;
        }
      }
      const o = kit || m?.userData?.decal ? patch(t) : m === ctx.facade ? painted(t) : m?.transparent ? real(t) : null; if (!o) return false;
      done.push(o); shards(o.centre, o.w, o.h, o.n); ctx.audio?.play?.('glass', 1, { x: o.centre.x, z: o.centre.z });
      ctx.bus?.emit('glass', { x: o.centre.x, y: o.centre.y, z: o.centre.z }); ctx.shadowsDirty = true;
      return true;
    },
    update(dt) { pieces?.update(dt); },
  };
}
