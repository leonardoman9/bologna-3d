const T = await import('three');
const used = [{"mx": 734.1, "mz": 787.35, "nx": -0.563, "nz": 0.827, "d": 9.686201525881884}, {"mx": 736.85, "mz": 769.7, "nx": -0.838, "nz": -0.545, "d": 15.263764280150447}, {"mx": 712.65, "mz": 789.8, "nx": 0.848, "nz": 0.53, "d": 16.525510582127183}, {"mx": 719.4, "mz": 765.1, "nx": 0.489, "nz": -0.872, "d": 17.586642658563477}];
const ray = new T.Raycaster(); ray.layers.enableAll();
const solid = []; b.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { let v = o; while (v && v.visible) v = v.parent; if (!v) solid.push(o); } });
const hit = (p, d, far) => { ray.set(p, d); ray.far = far; return ray.intersectObjects(solid, false)[0]; };
const why = {}; const inP = (u, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && u < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
let tried = 0, through = 0; const by = {}, ex = []; const t0 = performance.now();
for (const w of used) for (let du = -6; du <= 6; du += 1.3) for (let dp = 1; dp <= 7; dp += 1.3) {
  if (performance.now() - t0 > 90000) break;
  const x = w.mx - w.nz * du - w.nx * dp, z = w.mz + w.nx * du - w.nz * dp, from = new T.Vector3(x, 1.2, z);
  if (!hit(from, new T.Vector3(0, -1, 0), 1.7) || !hit(from, new T.Vector3(0, 1, 0), 4)) continue;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const h = hit(from, new T.Vector3(dx, 0, dz), 2.5);
    if (!h || h.distance < .5 || Math.abs(h.face.normal.y) > .5) continue;
    const low = hit(new T.Vector3(x, .5, z), new T.Vector3(dx, 0, dz), h.distance + .3); if (!low || Math.abs(low.distance - h.distance) > .25) continue;
    let px = x, pz = z; tried++;
    for (let s = 0; s < (h.distance + .8) / .08; s++) [px, pz] = b.geo.move(px, pz, dx * .08, dz * .08, .25, .4);
    const went = (px - x) * dx + (pz - z) * dz;
    if (went > h.distance + .45 && h.object.name === 'breach-space-walls') {
      const hx = x + dx * h.distance, hz = z + dz * h.distance, found = [];
      for (const S of b.damageStore.near(hx, hz, 2)) { if (!S.a) continue; const L = Math.hypot(S.b[0]-S.a[0], S.b[1]-S.a[1]), tx = (S.b[0]-S.a[0])/L, tz = (S.b[1]-S.a[1])/L;
        if (Math.abs(tx * dx + tz * dz) > .15) continue; const u = (hx-S.a[0])*tx + (hz-S.a[1])*tz, off = Math.abs((hx-S.a[0])*-tz + (hz-S.a[1])*tx); if (off > .45 || u < -.1 || u > L+.1 || S.y1 < 1 || S.y0 > 1.3) continue;
        const open = b.damageStore.openings(S.id).some(o => o.through && inP(u, 1.2, typeof o.polygon[0][0] === 'number' ? o.polygon : o.polygon[0]));
        found.push(S.kind + (open ? ':OPEN' : ':shut') + ' off=' + off.toFixed(1)); }
      const k = found.sort().join(', ') || 'NO SURFACE'; why[k] = (why[k] || 0) + 1; }
    if (went > h.distance + .45) { through++; const m = h.object, k = (m.name || (m.material?.userData?.inside ? 'FACADE' : Object.keys(m.userData).join('+') || m.material?.type)) + (h.face.normal.clone().dot(new T.Vector3(dx, 0, dz)) > 0 ? ' back' : ' front'); by[k] = (by[k] || 0) + 1; if (ex.length < 6) ex.push({ x: +x.toFixed(2), z: +z.toFixed(2), dx, dz, d: +h.distance.toFixed(2), k }); }
  }
}
return { tried, through, why, s: Math.round((performance.now() - t0) / 1000) };
