// Rails broken by a blast: a mark on the track, with the rail bent up and the stones thrown about, that a train either
// stops short of or leaves the rails on (lib/train-drive.js). One instanced mesh above ground and one below.
import * as THREE from 'three';
import { LEVEL } from './binari-plan.js';

const MAX = 32, BITS = 8, NEAR = 2;      // marks kept; pieces drawn for each; metres from a track within which a blast breaks it
const UNDER = 2, TOP = .17, TOP_AV = LEVEL.pit + .28;      // the layer of the underground camera, the top of the rails

export function trainMarks({ ctx, G, root, deep, local }) {
  const list = [], P = { x: 0, z: 0 }, o = new THREE.Object3D(), tint = new THREE.Color();
  let meshes = null, look = 0;
  function mesh(to, av) {
    const m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new (av ? THREE.MeshBasicMaterial : THREE.MeshLambertMaterial)({ color: 0xffffff }), MAX * BITS);
    m.count = 0; m.visible = false; if (av) { m.layers.enable(UNDER); m.renderOrder = 815; } to.add(m); return m;
  }
  function draw() {
    meshes ||= [mesh(root, false), mesh(deep, true)];
    for (let av = 0; av < 2; av++) {
      const m = meshes[av]; let n = 0;
      for (const k of list) {
        if (+k.av !== av) continue;
        let seed = k.seed; const R = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), y = av ? TOP_AV : TOP, turn = Math.atan2(-k.tz, k.tx);
        for (let i = 0; i < BITS; i++) {
          if (i < 2) {      // the two rails, torn and bent upwards
            const side = i ? .72 : -.72; o.position.set(k.x - k.tz * side, y + .16, k.z + k.tx * side); o.rotation.set((R() - .5) * .5, turn + (R() - .5) * .5, (i ? 1 : -1) * (.2 + R() * .2)); o.scale.set(1.5, .12, .08); tint.setHex(0x6d5446);
          } else {
            const s = .1 + R() * .22; o.position.set(k.x + (R() - .5) * 3, y - .1 + s / 2, k.z + (R() - .5) * 3); o.rotation.set(R() * 3, R() * 3, R() * 3); o.scale.set(s, s * .7, s * .9); tint.setHex(R() < .5 ? 0x8b857a : 0x5f5a52);
          }
          o.updateMatrix(); m.setMatrixAt(n, o.matrix); m.setColorAt(n, tint); n++;
        }
      }
      m.count = n; m.visible = n > 0; m.boundingSphere = null; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
  // a blast at (x, z): the rail breaks if one runs there
  function blast(x, z, av) {
    const q = G.nearest(x, z, av); if (!q || q.d > NEAR) return false;
    const ex = G.X[q.b] - G.X[q.a], ez = G.Z[q.b] - G.Z[q.a], l = Math.hypot(ex, ez) || 1;
    const k = { x: G.X[q.a] + ex * q.f, z: G.Z[q.a] + ez * q.f, tx: ex / l, tz: ez / l, av, seed: 1 + (Math.abs(x * 131 + z * 71) | 0) };
    if (list.some(p => p.av === av && Math.hypot(p.x - k.x, p.z - k.z) < 3)) return false;
    [k.u, k.d] = local(k.x, k.z); list.push(k); if (list.length > MAX) list.shift(); draw(); return true;
  }
  // metres from s along the route towards dir to the first broken place within far, else Infinity
  function ahead(st, s, dir, far) {
    if (!list.length) return Infinity;
    const av = !!st.r.t.av;
    for (let d = 0; d <= far; d += 2) {
      st.route.point(s + dir * d, P);
      for (let i = 0; i < list.length; i++) { const k = list[i]; if (k.av === av && Math.abs(k.x - P.x) < 2.2 && Math.abs(k.z - P.z) < 2.2) return d; }
    }
    return Infinity;
  }
  // the same for a train of the timetable, which runs along u on its own track
  function onCourse(r) {
    let best = Infinity; const dir = Math.sign(r.v) || r.dir, own = r.own;
    if (!list.length) return best;
    let front = -Infinity; for (let i = 0; i < own.length; i++) front = Math.max(front, dir * own[i].u + own[i].L / 2);
    for (let i = 0; i < list.length; i++) { const k = list[i]; if (k.av !== !!r.t.av || Math.abs(k.d - r.path(k.u)) > 2.5) continue; const d = dir * k.u - front; if (d > -2 && d < best) best = d; }
    return best;
  }
  // far from everybody the line is mended
  function update(dt) {
    if (!list.length || (look += dt) < 2) return; look = 0;
    const p = ctx.player; let n = 0;
    for (const k of list) if (Math.hypot(k.x - p.x, k.z - p.z) < 300) list[n++] = k;
    if (n !== list.length) { list.length = n; draw(); }
  }
  return { list, blast, ahead, onCourse, update };
}
