// The standing trains as vehicles of the city. Every train is a body on its rails: a mass, car by car, a state (speed,
// engine, damage) and an outline that is what stops walkers and road vehicles. Nothing drives them yet. A blow dents
// them and scratches the paint, breaks a window if it is hard, and rocks the car that took it, a little: they weigh
// forty tonnes a car and more. Road vehicles that hit them crumple as against anything that does not give way.
import * as THREE from 'three';
import { at, ROT } from './station-plan.js';
import { LIVERY } from './trains.js';
import { LEVEL } from './binari-plan.js';

const TONNES = { coach: 46, cab: 52, power: 68, loco: 74 };

// the outline of a closed car at walking height, round its nose if it has one
export function shutCar(wall, c, w) {
  const h = c.L / 2, sign = c.flip ? -1 : 1, U = x => c.u + x * sign, n = c.nose || 0, tip = c.kind === 'loco' ? w * .72 : n > 4 ? w * .3 : w * .6;
  const half = n && c.kind !== 'loco' ? [[-h, w], [h - n, w], [h - n * .4, w * .86], [h - .25, tip]] : n ? [[-h, tip], [-h + n, w], [h - n, w], [h, tip]] : [[-h, w], [h, w]];
  const ring = [...half.map(([x, z]) => [U(x), c.d + z]), ...half.reverse().map(([x, z]) => [U(x), c.d - z])];
  ring.forEach((p, i) => { const q = ring[(i + 1) % ring.length]; wall(p[0], p[1], q[0], q[1]); });
}

function scar(seed, glass) {
  const g = document.createElement('canvas'); g.width = g.height = 128; const x = g.getContext('2d'); let s = seed;
  const R = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  if (glass) { x.strokeStyle = '#eef6fa'; x.lineWidth = 1.5; for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + R() * .3; x.beginPath(); x.moveTo(64, 64); let r = 0; while (r < 40 + R() * 22) { r += 12; x.lineTo(64 + Math.cos(a) * r + (R() - .5) * 8, 64 + Math.sin(a) * r + (R() - .5) * 8); } x.stroke(); } }
  else { const d = x.createRadialGradient(64, 64, 4, 64, 64, 60); d.addColorStop(0, 'rgba(20,18,16,.75)'); d.addColorStop(.6, 'rgba(30,28,26,.35)'); d.addColorStop(1, 'rgba(30,28,26,0)'); x.fillStyle = d; x.beginPath(); x.ellipse(64, 64, 60, 38, 0, 0, 7); x.fill();
    for (let i = 0; i < 14; i++) { x.strokeStyle = i % 3 ? 'rgba(200,204,208,.85)' : 'rgba(15,15,15,.8)'; x.lineWidth = 1 + R() * 2.5; const y = 40 + R() * 48, a = 10 + R() * 50; x.beginPath(); x.moveTo(a, y); x.lineTo(a + 30 + R() * 50, y + (R() - .5) * 14); x.stroke(); } }
  const t = new THREE.CanvasTexture(g); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export function trainBodies(ctx, { TRAINS, cars, place, root, deep }) {
  const vehicles = TRAINS.map((t, i) => {
    const own = cars.filter(c => c.t === t);
    for (const c of own) { c.mass = TONNES[c.kind] * 1000; c.damage = 0; c.roll = 0; c.swing = 0; }
    const v = { id: 'treno-' + i, kind: 'train', name: t.name, rail: true, track: t.d, u: t.u, length: t.len, width: LIVERY[t.cars[0][0]].w, underground: !!t.av,
      mass: own.reduce((s, c) => s + c.mass, 0), speed: 0, engine: false, drivable: false, cars: own, get damage() { return own.reduce((s, c) => Math.max(s, c.damage), 0); },
      hit: (x, z, speed, mass = 1500) => strike(v, x, z, speed, mass) };
    return v;
  });
  const marks = [], textures = [scar(7), scar(911), scar(5, true)], rocking = new Set();
  const materials = textures.map(map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  function mark(c, x, y, z, turn, size, tex) {
    const g = new THREE.PlaneGeometry(size, size * (tex === 2 ? .8 : .65));
    if (c.av) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(4).fill(4096 + ctx.binari.base), 1));
    const m = new THREE.Mesh(g, materials[tex]); m.position.set(x, y, z); m.rotation.y = turn; if (c.av) { m.layers.enable(2); m.renderOrder = 816; } (c.av ? deep : root).add(m); m.userData.t = c.t; marks.push(m);
    if (marks.length > 60) { const old = marks.shift(); old.removeFromParent(); old.geometry.dispose(); }
  }
  // a blow at world (x, z): the car it landed on, the side it came from
  function strike(v, x, z, speed, mass) {
    const [u, d] = ctx.station.local(x, z), w = v.width / 2;
    const c = v.cars.find(q => Math.abs(u - q.u) <= q.L / 2 + .4); if (!c || Math.abs(d - c.d) > w + 1.2 || !(speed > 2)) return false;
    const push = Math.min(1, mass * speed / (c.mass * 1.2)), side = d > c.d ? 1 : -1;
    c.damage = Math.min(1, c.damage + push * .25); c.swing = Math.min(.03, c.swing + push * .06); c.hitAt = 0; c.from = side; rocking.add(c);
    if (speed > 3.5) { const reach = c.L / 2 - Math.max(.6, c.nose * .8), mu = c.u + Math.max(-reach, Math.min(reach, u - c.u)), [px, pz] = at(mu, c.d + side * (w + .03)), base = c.floor ?? (c.av ? LEVEL.av + .05 : 1.37), turn = side > 0 ? ROT + Math.PI : ROT;
      mark(c, px, base + .75, pz, turn, Math.min(2.4, .5 + speed * .1), marks.length % 2);
      if (speed > 9) mark(c, px, base + 1.55, pz, turn, 1.1, 2); }
    return true;
  }
  const all = (x, z, speed, mass) => { for (const v of vehicles) if (strike(v, x, z, speed, mass)) return v; return null; };
  ctx.bus.on('crash', e => { if (e.vehicle) all(e.x, e.z, e.speed, e.mass || e.vehicle.t?.mass || 1500); });
  ctx.bus.on('impact', e => { if (e.by !== 'explosion') return; for (const v of vehicles) for (const c of v.cars) { if (!!c.av !== !!e.deep) continue; const [u, d] = ctx.station.local(e.x, e.z); if (Math.abs(u - c.u) < c.L / 2 + e.r && Math.abs(d - c.d) < e.r + 1.5) { const [x, z] = at(Math.max(c.u - c.L / 2, Math.min(c.u + c.L / 2, u)), c.d + Math.sign(d - c.d || 1) * v.width / 2); strike(v, x, z, 14, 6000); } } });
  const roll = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0), M = new THREE.Matrix4();
  return {
    vehicles,
    // marks of blows stay where they were made: a train that leaves takes them away with it
    clear(t) { for (let i = marks.length - 1; i >= 0; i--) if (marks[i].userData.t === t) { marks[i].removeFromParent(); marks[i].geometry.dispose(); marks.splice(i, 1); } },
    // a struck car swings on its springs and settles; true while any does, so the instances are placed again
    update(dt) {
      if (!rocking.size) return false;
      for (const c of rocking) {
        c.hitAt += dt; c.roll = c.swing * Math.exp(-c.hitAt * 2.4) * Math.sin(c.hitAt * 9) * (c.flip ? -1 : 1) * c.from;
        if (c.hitAt > 2) { c.roll = 0; c.swing = 0; rocking.delete(c); }
        c.m.copy(place(c)).multiply(M.makeRotationFromQuaternion(roll.setFromAxisAngle(X, c.roll)));
        if (c.group) c.group.rotation.set(c.roll, ROT + (c.flip ? Math.PI : 0), 0, 'YXZ');
      }
      return true;
    },
  };
}
