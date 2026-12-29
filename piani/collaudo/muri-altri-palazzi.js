const T = await import('three');
const inP = (u, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && u < (r[j][0] - r[i][0]) * (y - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const res = [];
for (const [ax, az] of [[380, -260], [-420, 180], [150, 520]]) {
  b.hurt.health = 1; b.placePlayer(ax, az, 0, 0); await sleep(9000);
  // a place where two stretches of one wall line meet
  const list = [...b.damageStore.near(ax, az, 60)].filter(S => S.a && S.kind === 'house' && Math.hypot(S.b[0]-S.a[0], S.b[1]-S.a[1]) > 4);
  let joint = null;
  for (const A of list) { for (const B of list) { if (A === B) continue; const ax_ = (A.b[0]-A.a[0]), az_ = (A.b[1]-A.a[1]), la = Math.hypot(ax_, az_), tx = ax_/la, tz = az_/la;
      const off = p => Math.abs((p[0]-A.a[0]) * -tz + (p[1]-A.a[1]) * tx); if (off(B.a) > .05 || off(B.b) > .05) continue;
      const u0 = (B.a[0]-A.a[0])*tx + (B.a[1]-A.a[1])*tz, u1 = (B.b[0]-A.a[0])*tx + (B.b[1]-A.a[1])*tz;
      if (Math.abs(Math.min(u0,u1) - la) < .05) { joint = { A, tx, tz, la }; break; } } if (joint) break; }
  if (!joint) { res.push({ at: [ax, az], joint: null, n: list.length }); continue; }
  const { A, tx, tz, la } = joint, jx = A.a[0] + tx * (la - 1), jz = A.a[1] + tz * (la - 1), nx = -tz, nz = tx;
  b.placePlayer(jx + nx * 9, jz + nz * 9, Math.atan2(nx, nz), 0); await sleep(3000);
  for (const s of [.4, -.4]) { b.hurt.health = 1; b.fire.blast(jx + nx * s, jz + nz * s, { power: 4.5, height: 1.7 }); await sleep(5000); }
  b.scene.updateMatrixWorld(true);
  const solid = []; b.scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.material?.userData?.inside) { let v = o; while (v && v.visible) v = v.parent; if (!v) solid.push(o); } });
  const ray = new T.Raycaster(); ray.layers.enableAll(); let samples = 0, left = 0, holes = 0;
  const x0 = A.a[0], z0 = A.a[1], ops = b.damageStore.openings(A.id).filter(o => o.through);
  for (const o of ops) { const r = typeof o.polygon[0][0] === 'number' ? o.polygon : o.polygon[0]; const us = r.map(p => p[0]), ys = r.map(p => p[1]); holes++;
    for (let u = Math.min(...us) + .15; u < Math.min(la, Math.max(...us)) - .1; u += .3) for (let y = Math.max(.2, Math.min(...ys) + .15); y < Math.max(...ys) - .1; y += .3) {
      if (!inP(u, y, r)) continue; samples++;
      ray.set(new T.Vector3(x0 + tx * u + nx * .03, y, z0 + tz * u + nz * .03), new T.Vector3(-nx, 0, -nz)); ray.far = .06;
      if (ray.intersectObjects(solid, false).length) left++; } }
  res.push({ at: [Math.round(jx), Math.round(jz)], holes, samples, left });
}
return res;
