const T = await import('three');
b.setMode?.("walk"); b.placePlayer(729.0, 794.8); await sleep(9000);
const g = (x, z) => b.geo.height?.(x, z) || 0;
const inP = (x, z, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > z) !== (r[j][1] > z) && x < (r[j][0] - r[i][0]) * (z - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const used = [{"mx": 734.1, "mz": 787.35, "nx": -0.563, "nz": 0.827, "d": 9.686201525881884}, {"mx": 736.85, "mz": 769.7, "nx": -0.838, "nz": -0.545, "d": 15.263764280150447}, {"mx": 712.65, "mz": 789.8, "nx": 0.848, "nz": 0.53, "d": 16.525510582127183}, {"mx": 719.4, "mz": 765.1, "nx": 0.489, "nz": -0.872, "d": 17.586642658563477}];
for (const w of used) { b.hurt.health = 1; b.fire.blast(w.mx + w.nx * .4, w.mz + w.nz * .4, { power: 1.7, height: 1.4 }); await sleep(1800); b.hurt.health = 1; b.fire.blast(w.mx - w.nx * 2.5, w.mz - w.nz * 2.5, { power: 1.7, height: 1.4 }); await sleep(1800); }
await sleep(3000);
const ray = new T.Raycaster(); ray.layers.enableAll();
const solid = []; b.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.visible) { let v = o; while (v && v.visible) v = v.parent; if (!v) solid.push(o); } });
const lift = (x, y, z) => new T.Vector3(x, y, z);
const found = []; let rooms = 0;
for (const w of used) for (let du = -5; du <= 5; du += 1) for (const h of [.8, 1.6, 2.4]) {
  const tx = -w.nz, tz = w.nx, x = w.mx + tx * du - w.nx * 1.5, z = w.mz + tz * du - w.nz * 1.5, y = g(x, z) + h;
  const from = lift(x, y, z), dir = lift(w.nx, 0, w.nz);
  ray.set(from, new T.Vector3(0, -1, 0)); ray.far = h + .6; if (!ray.intersectObjects(solid, false).length) continue;
  ray.set(from, new T.Vector3(0, 1, 0)); ray.far = 3.5; if (!ray.intersectObjects(solid, false).length) continue;
  rooms++;
  ray.set(from, dir); ray.far = 4; if (ray.intersectObjects(solid, false).length) continue;
  ray.set(from.clone().addScaledVector(dir, 4), dir.clone().negate()); ray.far = 3.6;
  const back = ray.intersectObjects(solid, false)[0];
  if (back && back.distance > 1.5 && back.distance < 3.4) found.push({ wall: [Math.round(w.mx), Math.round(w.mz)], du, h, depth: +(back.distance - 2.5).toFixed(2), mesh: back.object.name || back.object.parent?.name || back.object.material?.type, side: back.object.material?.side, ch: !!b.geo.free?.(w.mx + tx * du, w.mz + tz * du, .2) });
}
return { p: [Math.round(b.player.x), Math.round(b.player.z)], walls: used.map(w => [Math.round(w.mx), Math.round(w.mz)]), meshes: solid.length, rooms, n: found.length, found: found.slice(0, 40).map(f => [f.wall[0], f.du, f.h, f.depth]) };
