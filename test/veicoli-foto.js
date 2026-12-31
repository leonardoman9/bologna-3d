// Page side of test/veicoli-foto.mjs: the same pictures of every vehicle asked for (NAMES), one row each.
const T = b.traffic, D = T.driving, types = (await import('/lib/vehicles.js')).TYPES, { MODELS } = await import('/lib/model-cars.js'), dmg = await import('/lib/vehicle-damage.js'), THREE = await import('three');
const X = 20, Z = -103, YAW = 1.45, w = 300, h = 210, cam = b.camera, notes = {};
const frames = n => new Promise(r => { const f = () => n-- > 0 ? requestAnimationFrame(f) : r(); f(); });
const make = (n, x = X, z = Z, yaw = YAW) => { const v = T.make(types.findIndex(t => t.n === MODELS[n].type), x, z, yaw); v.mode = 3; v.driver = false; v.flags = 0; v.model = n; v.paint = new THREE.Color(MODELS[n].fixed ? '#ffffff' : '#1e8ea8'); T.reg(v, true); T.drop(v, true); return v; };
const away = v => { v.x = 9000; v.mode = 0; T.sync?.(v); };
const list = NAMES || Object.keys(MODELS), cols = 11, cv = document.createElement('canvas'); cv.width = cols * w; cv.height = list.length * h; const G = cv.getContext('2d'); let col = 0, row = 0;
const put = t => { G.drawImage(b.renderer.domElement, col * w, row * h, w, h); G.fillStyle = '#000'; G.fillRect(col * w, row * h, t.length * 7 + 8, 16); G.fillStyle = '#ff0'; G.font = '12px monospace'; G.fillText(t, col * w + 4, row * h + 12); col++; };
// a picture from (right, up, back) of the vehicle, in its own axes, towards its middle
const shot = (t, v, at, fov = 40, look = [0, v.t.h * .45, 0]) => { b.frozen = true; const p = cam.position.clone(), q = cam.quaternion.clone(), f = cam.fov, near = cam.near, c = Math.cos(v.yaw), s = Math.sin(v.yaw), y = b.geo.vfloor(v, v.x, v.z), W = a => [v.x + c * a[0] + s * a[2], y + a[1], v.z - s * a[0] + c * a[2]];
  cam.position.set(...W(at)); cam.fov = fov; cam.near = .05; cam.updateProjectionMatrix(); cam.lookAt(...W(look)); cam.updateMatrixWorld(); b.renderer.render(b.scene, cam); put(t); cam.position.copy(p); cam.quaternion.copy(q); cam.fov = f; cam.near = near; cam.updateProjectionMatrix(); b.frozen = false; };
if (b.tutorial) b.tutorial.show = () => false;      // the first ride on a scooter opens a lesson that stops the whole game
b.setTime(11); b.weather?.set?.('clear', true); b.placePlayer(X + 6, Z + 3, YAW); T.graph.ensure(X, Z, 400); await sleep(1200);
// somewhere open, 34 to 44 m off: farther than the change to the light shape
let FAR = [X, Z + 80]; for (let i = 0, best = 0; i < 48; i++) { const a = i * .131, d = 34 + i % 3 * 5, x = X + Math.sin(a) * d, z = Z + Math.cos(a) * d; if (b.geo.inBuilding(x, z)) continue; const q = b.geo.wallDistance(x, z, 9); if (q > best) { best = q; FAR = [x, z]; } }
for (const n of list) {
  col = 0; const e0 = b.blackbox.errors.length, two = MODELS[n].two, L = MODELS[n].length, R = L * .8 + 2.2, info = notes[n] = {}; let v = null;
  try {
    v = make(n); b.placePlayer(v.x + 5, v.z + 3, YAW); await frames(14);
    shot(n, v, [-R * .75, 1.7, -R * .75]); shot('dietro', v, [R * .75, 2.2, R * .75]);
    if (!two) { v.door = 1.05; await frames(4); shot('aperta', v, [-R * .85, 1.5, -R * .2]); v.door = 0; await frames(3); }
    else shot('lato', v, [-R, 1, 0]);
    // hurt all round, then mended
    for (const [a, c] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const s = Math.sin(v.yaw), k = Math.cos(v.yaw); dmg.damageVehicle(v, 11, v.x + k * c * v.hw - s * -a * v.hl, v.z - s * c * v.hw - k * -a * v.hl); }
    await frames(8); shot('rotta', v, [-R * .75, 1.9, -R * .75]); info.danno = +(v.dmg || 0).toFixed(2); dmg.repairVehicle(v); v.dmg = 0; await frames(6); shot('riparata', v, [-R * .75, 1.9, R * .75]); away(v);
    // driven: still, the legs, and fast
    v = make(n); b.placePlayer(v.x + 2, v.z, v.yaw); await sleep(60); D.enter(v); for (let k = 0; k < 60 && D.v !== v || k < 60 && D.board.active; k++) { D.board.skip?.(); await sleep(30); }
    if (D.v !== v) info.guida = 'non si sale'; D.first = true; for (let k = 0; k < 30; k++) { D.blend = 0; await frames(1); } D.tilt = D.off = 0; await sleep(260); await frames(1); put('guida'); D.tilt = -.62; await sleep(120); await frames(1); put('gambe'); D.tilt = 0;
    v.u = two ? 9 : 34; v.vx = -Math.sin(v.yaw) * v.u; v.vz = -Math.cos(v.yaw) * v.u; await frames(3); put('veloce'); v.u = v.vx = v.vz = 0; D.first = false; await frames(2);
    shot('alla guida', v, [-R * .62, 1.8, -R * .55]);
    // thrown over with the driver in it: nobody may stick out of the bodywork
    const r = !two && b.vehicles?.enter(v); if (r) { const s = Math.sin(v.yaw), k = Math.cos(v.yaw); r.rb.setLinvel({ x: 0, y: 4.5, z: 0 }, true); r.rb.setAngvel({ x: -s * 3.6, y: 0, z: -k * 3.6 }, true); for (let k = 0; k < 40 && v.rig === r && (k < 14 || Math.abs(r.rb.linvel().y) > .15); k++) await sleep(100); info.piega = v.tip ? Math.round(Math.acos(Math.max(-1, Math.min(1, v.tip.up))) * 57.3) : 0; shot('ribaltata ' + info.piega, v, [-R * .7, 1.9, -R * .6], 40, [0, .6, 0]); }
    try { D.leave(); } catch {} D.v = null; b.driver = null; D.board.a = null; away(v);
    // the light shape it has from 75 m away, seen from close by
    v = make(n, FAR[0], FAR[1]); await sleep(200); info.leggero = !!v.farAway; shot('da lontano', v, [-R * .75, 1.7, -R * .75]); away(v);
  } catch (e) { info.errore = String(e.stack || e).slice(0, 200); try { D.leave(); } catch {} D.v = null; b.driver = null; if (v) away(v); }
  await frames(2); if (b.blackbox.errors.length > e0) info.console = b.blackbox.errors.slice(e0).map(e => e.text.slice(0, 120)); row++;
}
return { notes, img: cv.toDataURL('image/jpeg', .85) };
