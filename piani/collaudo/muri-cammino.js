const T = await import('three');
const used = [{"mx": 734.1, "mz": 787.35, "nx": -0.563, "nz": 0.827, "d": 9.686201525881884}, {"mx": 736.85, "mz": 769.7, "nx": -0.838, "nz": -0.545, "d": 15.263764280150447}, {"mx": 712.65, "mz": 789.8, "nx": 0.848, "nz": 0.53, "d": 16.525510582127183}, {"mx": 719.4, "mz": 765.1, "nx": 0.489, "nz": -0.872, "d": 17.586642658563477}];
const ray = new T.Raycaster(); ray.layers.enableAll();
const solid = []; b.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh) { let v = o; while (v && v.visible) v = v.parent; if (!v) solid.push(o); } });
const hit = (p, d, far) => { ray.set(p, d); ray.far = far; return ray.intersectObjects(solid, false)[0]; };
let tried = 0, through = 0; const by = {}, ex = []; const t0 = performance.now();
for (const w of used) for (let du = -6; du <= 6; du += 1.3) for (let dp = 1; dp <= 7; dp += 1.3) {
  if (performance.now() - t0 > 90000) break;
  const x = w.mx - w.nz * du - w.nx * dp, z = w.mz + w.nx * du - w.nz * dp, from = new T.Vector3(x, 1.2, z);
  if (!hit(from, new T.Vector3(0, -1, 0), 1.7) || !hit(from, new T.Vector3(0, 1, 0), 4)) continue;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const h = hit(from, new T.Vector3(dx, 0, dz), 2.5);
    if (!h || h.distance < .5 || Math.abs(h.face.normal.y) > .5) continue;
    const low = hit(new T.Vector3(x, .5, z), new T.Vector3(dx, 0, dz), h.distance + .3); if (!low || Math.abs(low.distance - h.distance) > .25) continue;
    let nx = h.face.normal.x, nz = h.face.normal.z; const nl = Math.hypot(nx, nz) || 1; nx /= nl; nz /= nl;
    if (nx * dx + nz * dz > 0) nx = -nx, nz = -nz;
    const hx = x + dx * h.distance, hz = z + dz * h.distance, sx = hx + nx * .55, sz = hz + nz * .55;
    if (!b.geo.free(sx, sz, .25, true, .4) || b.geo.penetrates(sx, sz, .25, .4)) continue;
    let px = sx, pz = sz; tried++;
    for (let s = 0; s < 16; s++) [px, pz] = b.geo.move(px, pz, -nx * .08, -nz * .08, .25, .4);
    const side = (px - hx) * nx + (pz - hz) * nz, lat = Math.abs((px - hx) * -nz + (pz - hz) * nx);
    if (side < -.3 && lat < .2) { through++; const k = h.object.name || (h.object.material?.userData?.inside ? 'FACADE' : h.object.material?.type); by[k] = (by[k] || 0) + 1; if (ex.length < 8) ex.push({ hx: +hx.toFixed(2), hz: +hz.toFixed(2), nx: +nx.toFixed(2), nz: +nz.toFixed(2), k }); }
  }
}
return { tried, through, by, ex, s: Math.round((performance.now() - t0) / 1000) };
