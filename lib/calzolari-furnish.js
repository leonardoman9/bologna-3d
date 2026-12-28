// Furniture and fixtures of the three flats of Via Alfredo Calzolari 34 (3rd floor three-room flat from the 3rd-floor
// listing, 6th floor two-room flat, 7th floor attic). Every piece is its own Object3D registered with the common indoor
// physics (lib/indoor.js): it can be pushed, knocked over and carried, and returns home when left out of sight.
// CC0 models in models/calzolari/ (Poly Haven, 3DAssets.dev) are combined with a few simple pieces built here
// (kitchen wall units, TV consoles, plants, outdoor sets) reflecting the published photos; photo textures are not used.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { registerProp } from './indoor.js';
import * as P from './calzolari-plan.js';

const MODELS = {
  coffee: 'modern_coffee_table_01/modern_coffee_table_01.gltf',
  armchair: 'modern_arm_chair_01/modern_arm_chair_01.gltf',
  diningChair: 'dining_chair_02/dining_chair_02.gltf',
  doubleBed: 'room/double_bed.glb',
  singleBed: 'room/single_bed.glb',
  sofa: 'room/sofa.glb',
  diningTable: 'room/dining_table.glb',
  nightstand: 'room/nightstand.glb',
  wardrobe: 'room/wardrobe.glb',
  kitchenSink: 'room/kitchen_sink.glb',
  kitchenDrawers: 'room/kitchen_drawers.glb',
  toilet: 'room/toilet_ready.glb',
  vanity: 'room/bath_vanity.glb',
  shower: 'room/shower_tray.glb',
};

export async function furnish(ctx, api, H0) {
  const loader = new GLTFLoader(), originals = {};
  const baseUrl = new URL('../models/calzolari/', import.meta.url);
  await Promise.all(Object.entries(MODELS).map(async ([name, rel]) => {
    try {
      const gltf = await loader.loadAsync(new URL(rel, baseUrl).href);
      const scene = gltf.scene;
      scene.traverse(o => {
        if (!o.isMesh) return;
        o.castShadow = false; o.receiveShadow = true;
        const g = o.geometry;
        if (!g.attributes.aGround) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + H0), 1));
      });
      originals[name] = scene;
    } catch (e) { console.warn('calzolari: model', name, e.message); }
  }));
  api.root.updateMatrixWorld(true);
  const loose = api.loose;
  const worldRootYaw = api.root.rotation.y;
  const placed = [];
  const matCache = new Map();
  const mat = (color, rough = .8, metal = 0) => {
    const k = color + rough + metal;
    let m = matCache.get(k); if (!m) matCache.set(k, m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
    return m;
  };
  const tag = (g) => { if (!g.attributes.aGround) g.setAttribute('aGround', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(4096 + H0), 1)); return g; };
  // small group of boxes: parts = [w,h,d, x,y,z, color, ry?]
  const simple = (parts, rough = .8, metal = 0) => {
    const g = new THREE.Group();
    for (const [w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0] of parts) {
      const geo = tag(new THREE.BoxGeometry(w, h, d)); const m = new THREE.Mesh(geo, mat(color, rough, metal));
      m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.receiveShadow = true; g.add(m);
    }
    return g;
  };
  const add = (name, floor, u, v, angle, object, mass, roomRect, yOff = 0) => {
    if (!object) return null;
    const [x, z] = P.world(u, v);
    object.position.set(u, P.floorY(floor) + .035 + yOff, v);
    object.rotation.y = angle;
    object.updateMatrixWorld(true);
    loose.add(object);
    const prop = registerProp(ctx, object, {
      mass, walls: false,
      room: (wx, wz, fl) => {
        const [lu, lv] = P.local(wx, wz);
        if (!P.inRect(lu, lv, roomRect)) return false;
        const want = H0 + P.floorY(floor);
        return Math.abs(fl - want) < .9;
      },
    });
    if (prop) placed.push({ name, prop, floor, roomRect });
    return prop;
  };
  const clone = (name) => originals[name] ? originals[name].clone(true) : null;
  const copy = (name, floor, u, v, angle, scale, mass, roomRect, yOff = 0, opt = {}) => {
    const o = clone(name); if (!o) return null;
    o.scale.setScalar(scale ?? 1);
    if (opt.tint) o.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); if (m.material.color) m.material.color.multiply(new THREE.Color(opt.tint)); } });
    return add(name, floor, u, v, angle, o, mass, roomRect, yOff);
  };

  const yr = Math.PI;            // faces the street (-v)
  const yl = -Math.PI / 2;       // faces -u
  const yR = Math.PI / 2;        // faces +u
  const yB = 0;                  // faces +v (inland)

  // ---------------- reusable built-ins
  function kitchenWallUnits(width, color = '#f2f1ed', top = '#3c3e42') {
    // run along +x (width), back against z=0 (wall at -z?); returns group with base cabinets, worktop, sink, hob, wall units
    const p = [];
    p.push([width, .86, .6, width / 2, .43, .3, color]);                       // base run
    p.push([width + .02, .045, .64, width / 2, .885, .3, top]);                // dark worktop
    for (let i = 0; i < Math.round(width / .6); i++) p.push([.52, .015, .02, .3 + i * .6, .55 + (i % 2) * .15, .602, '#c7c5c0']);
    p.push([width, .58, .34, width / 2, 2.0, .17, color]);                      // wall units
    for (let i = 0; i < Math.round(width / .6); i++) p.push([.54, .015, .02, .3 + i * .6, 1.96, .345, '#c7c5c0']);
    p.push([width, .06, .36, width / 2, 1.68, .18, '#dedcd6']);
    // sink bowl + tap + hob
    p.push([.58, .03, .42, Math.min(.75, width * .35), .9, .3, '#9fa4a7']);
    p.push([.46, .02, .3, Math.min(.75, width * .35), .915, .3, '#6f7376']);
    p.push([.04, .26, .04, Math.min(.75, width * .35), 1.03, .12, '#b8bbbd']);
    p.push([.04, .03, .22, Math.min(.75, width * .35), 1.16, .21, '#b8bbbd']);
    p.push([.56, .02, .48, Math.min(width - .75, width * .66), .905, .3, '#1f2123']);
    p.push([.4, .46, .015, Math.min(width - .75, width * .66), .79, .605, '#202224']);
    p.push([.56, .52, .025, Math.min(width - .75, width * .66), 1.62, .33, '#c9ccce']);      // hood
    return simple(p, .55, .1);
  }
  function tvConsole(width = 1.6) {
    return simple([
      [width, .46, .42, 0, .25, 0, '#e9e8e4'], [width + .02, .03, .45, 0, .495, 0, '#2c2e31'],
      [.9, .52, .045, 0, 1.18, 0, '#15181b'], [.86, .48, .01, 0, 1.18, .026, '#2a3138'],
      [.3, .06, .16, 0, .52, 0, '#2b2d30'],
    ], .6);
  }
  function wardrobeProp(width, height, color = '#f0efeb', mirrors = true) {
    const parts = [[width, height, .58, 0, height / 2, 0, color], [width + .03, .05, .62, 0, height + .025, 0, '#dedcd7']];
    const doors = Math.max(2, Math.round(width / .55));
    for (let i = 0; i < doors; i++) {
      const x = -width / 2 + (i + .5) * width / doors;
      parts.push([width / doors - .025, height - .12, .025, x, height / 2, .3, mirrors && i % 2 === 0 ? '#8e9aa0' : '#e5e4e0']);
      parts.push([.025, .22, .035, x + width / doors / 2 - .07, height * .54, .32, '#8e9092']);
    }
    return simple(parts, .45, .05);
  }
  function plant(height = 1.1, potColor = '#8a8278') {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(tag(new THREE.CylinderGeometry(.16, .12, .28, 12)), mat(potColor, .8)); pot.position.y = .14; g.add(pot);
    const stem = new THREE.Mesh(tag(new THREE.CylinderGeometry(.025, .03, height - .28, 6)), mat('#4a6b3c', .85)); stem.position.y = .28 + (height - .28) / 2; g.add(stem);
    let n = 5;
    for (let i = 0; i < 9; i++) {
      n = (n * 37 + 11) % 97;
      const leaf = new THREE.Mesh(tag(new THREE.SphereGeometry(.11 + (n % 5) * .025, 7, 5)), mat(i % 3 ? '#3d6a3c' : '#4f7d46', .85));
      leaf.scale.set(1.5, .45, 1);
      leaf.position.set(((n % 9) - 4) * .06, .45 + i * (height - .45) / 10, ((n % 7) - 3) * .05);
      leaf.rotation.set((n % 5) * .2, n * .7, (n % 3) * .3);
      g.add(leaf);
    }
    return g;
  }
  function pottedBush(height = .55, spread = .45, potColor = '#7d786f') {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(tag(new THREE.BoxGeometry(.42, .34, .42)), mat(potColor, .85)); pot.position.y = .17; g.add(pot);
    const soil = new THREE.Mesh(tag(new THREE.BoxGeometry(.36, .02, .36)), mat('#4a3c30', .95)); soil.position.y = .345; g.add(soil);
    let n = 3;
    for (let i = 0; i < 10; i++) {
      n = (n * 29 + 7) % 101;
      const b = new THREE.Mesh(tag(new THREE.IcosahedronGeometry(spread * (.5 + (n % 4) * .1), 0)), mat(i % 2 ? '#365f36' : '#45703f', .88));
      b.position.set(((n % 7) - 3) * .09, .38 + (i % 4) * height * .16, (((n * 3) % 7) - 3) * .08);
      b.scale.y = .8; g.add(b);
    }
    return g;
  }
  function bathroomExtras(floor, u, v, ang, roomRect, opts = {}) {
    // mirror cabinet, towel warmer, shower screen glass; small fixed-looking but registered props
    const mirror = simple([[.62, .72, .05, 0, 1.42, 0, '#d9dbdc'], [.56, .66, .02, 0, 1.42, .035, '#a9bcc5']], .2, .1);
    add('mirror', floor, u, v, ang, mirror, 6, roomRect);
    const rail = simple([[.5, .82, .04, 0, 1.15, 0, '#ecebe6']], .4, .2);
    for (let k = 0; k < 7; k++) { const bar = new THREE.Mesh(tag(new THREE.BoxGeometry(.46, .022, .05)), mat('#f2f1ed', .4, .2)); bar.position.set(0, .8 + k * .115, .035); rail.add(bar); }
    add('towelRail', floor, u + (opts.tu || 0), v + (opts.tv || 0), ang, rail, 8, roomRect);
  }
  function bistroSet(floor, u, v, roomRect, chairU = null, chairV = null, chairAng = 0) {
    const table = simple([[.46, .04, .46, 0, .68, 0, '#8b9a83'], [.05, .66, .05, 0, .33, 0, '#5f6c5a'], [.32, .03, .32, 0, .02, 0, '#5f6c5a']], .55, .2);
    add('bistroTable', floor, u, v, 0, table, 7, roomRect);
    const ch = simple([[.38, .035, .38, 0, .43, 0, '#8b9a83'], [.38, .36, .03, 0, .63, -.17, '#8b9a83'], [.03, .42, .03, -.16, .22, -.16, '#5f6c5a'], [.03, .42, .03, .16, .22, -.16, '#5f6c5a'], [.03, .42, .03, -.16, .22, .16, '#5f6c5a'], [.03, .42, .03, .16, .22, .16, '#5f6c5a']], .55, .2);
    add('bistroChair', floor, chairU ?? u, chairV ?? v + .62, chairAng, ch, 4, roomRect);
  }
  function acUnit(floor, u, v, ang, roomRect, yOff = .25) {
    const g = simple([[.78, .56, .3, 0, 0, 0, '#e8e6df'], [.6, .42, .02, -.04, 0, .16, '#c9c7c0'], [.34, .34, .02, .22, 0, .16, '#5d6063']], .7);
    add('ac', floor, u, v, ang, g, 28, roomRect, yOff);
  }
  function outdoorSet(floor, u, v, roomRect, style = 'green') {
    const col = style === 'green' ? '#6d8a67' : '#e9e7df';
    const table = simple([[.8, .04, .8, 0, .73, 0, col], [.04, .72, .04, 0, .36, 0, col], [.42, .03, .42, 0, .02, 0, col]], .55, .3);
    add('outdoorTable', floor, u, v, 0, table, 12, roomRect);
    for (const [du, dv, a] of [[-.62, 0, Math.PI / 2], [.62, 0, -Math.PI / 2]]) {
      const ch = simple([[.42, .035, .42, 0, .44, 0, col], [.42, .4, .03, 0, .66, -.19, col], [.03, .43, .03, -.18, .22, -.18, col], [.03, .43, .03, .18, .22, -.18, col], [.03, .43, .03, -.18, .22, .18, col], [.03, .43, .03, .18, .22, .18, col]], .55, .3);
      add('outdoorChair', floor, u + du, v + dv, a, ch, 5, roomRect);
    }
  }

  // ================================================================ FLOOR 3 — three-room flat (59 m², published photos)
  {
    const n = 3, R = P.APTS[3].rooms.reduce((m, r) => (m[r.name] = r.rect, m), {});
    const TA = P.APTS[3].terraces[0].rect, TB = P.APTS[3].terraces[1].rect;
    // living + open kitchen
    copy('sofa', n, -0.92, -3.35, yR, 1, 40, R.living);
    copy('coffee', n, 0.25, -3.35, yB, 1, 14, R.living);
    add('kitchen3', n, 4.6, -4.85, -Math.PI / 2, kitchenWallUnits(2.65), 75, R.living);      // run along the east wall, from v=-4.85 towards -2.2
    // dining table near the terrace
    copy('diningTable', n, 2.55, -4.75, 0, .82, 32, R.living);
    for (const [du, dv, a] of [[0, -.78, 0], [0, .78, Math.PI], [-.85, 0, -Math.PI / 2], [.85, 0, Math.PI / 2]]) copy('diningChair', n, 2.55 + du, -4.75 + dv, a, 1, 6, R.living);
    add('tvUnit3', n, 3.15, -1.82, yr, tvConsole(1.7), 26, R.living);
    add('plant3', n, -0.95, -6.25, 0, plant(1.25), 8, R.living);
    // left bedroom: double bed, wardrobe, nightstand
    copy('doubleBed', n, -7.55, -3.35, 3 * Math.PI / 2, 1, 48, R.leftBed, 0, { tint: '#dfe0dc' });
    copy('nightstand', n, -8.72, -4.45, Math.PI / 2, 1, 8, R.leftBed);
    copy('nightstand', n, -8.72, -2.25, Math.PI / 2, 1, 8, R.leftBed);
    add('wardrobeL', n, -5.9, -1.85, yr, wardrobeProp(1.7, 2.3, '#f1f0ec', true), 65, R.leftBed);
    add('plantL', n, -8.85, -6.35, 0, plant(.95, '#b9aa92'), 7, R.leftBed);
    // right bedroom: single bed + desk + wardrobe
    copy('singleBed', n, 7.55, -4.15, Math.PI, 1, 34, R.rightBed);
    copy('nightstand', n, 8.82, -5.2, yl, 1, 8, R.rightBed);
    add('wardrobeR', n, 6.7, -1.83, yr, wardrobeProp(1.45, 2.25, '#eceae6', false), 58, R.rightBed);
    add('deskR', n, 8.75, -2.3, yl, simple([[.95, .05, .55, 0, .74, 0, '#d7b98d'], [.05, .72, .05, -.42, .36, -.22, '#3e3f42'], [.05, .72, .05, .42, .36, -.22, '#3e3f42'], [.05, .72, .05, -.42, .36, .22, '#3e3f42'], [.05, .72, .05, .42, .36, .22, '#3e3f42']], .6), 20, R.rightBed);
    add('chairDeskR', n, 7.95, -2.35, yR, simple([[.44, .04, .44, 0, .46, 0, '#f2f1ed'], [.04, .42, .42, -.19, .7, 0, '#f2f1ed'], [.03, .45, .03, -.17, .23, -.17, '#c0c2c3'], [.03, .45, .03, -.17, .23, .17, '#c0c2c3'], [.03, .45, .03, .17, .23, -.17, '#c0c2c3'], [.03, .45, .03, .17, .23, .17, '#c0c2c3']], .55, .2), 5, R.rightBed);
    // bathroom: shower, toilet, vanity, mirror, towel rail (grey tiles around shower)
    copy('shower', n, -3.15, -4.15, 0, 1, 24, R.bath);
    copy('toilet', n, -3.25, -2.55, yR, 1, 18, R.bath);
    copy('vanity', n, -2.35, -1.74, yr, 1, 16, R.bath);
    bathroomExtras(n, -2.35, -1.56, yr, R.bath, { tu: 0, tv: 0 });
    // side balconies on the west and east gables: bistro set in the free end, doorway left clear
    bistroSet(n, -10.26, -4.22, TA, -9.68, -4.18, -Math.PI / 2);
    add('terracePlant3a', n, -10.28, -6.0, 0, pottedBush(.38, .27), 11, TA);
    bistroSet(n, 10.26, -5.86, TB, 9.68, -5.86, Math.PI / 2);
    add('terracePlant3c', n, 10.28, -4.0, 0, pottedBush(.38, .27), 11, TB);
  }

  // ================================================================ FLOOR 6 — two-room flat (40 m², 6th floor listing)
  {
    const n = 6, R = P.APTS[6].rooms.reduce((m, r) => (m[r.name] = r.rect, m), {});
    const T = P.APTS[6].terraces[0].rect;
    // living with open kitchen
    copy('sofa', n, 4.68, -5.3, -Math.PI / 2, 1, 38, R.living, 0, { tint: '#b9bdc2' });
    copy('coffee', n, 3.85, -5.3, yl, .9, 13, R.living);
    add('kitchen6', n, 5.0, -1.5, Math.PI, kitchenWallUnits(2.8), 72, R.living);      // along the south wall, from u=5.0 towards 2.2
    copy('diningTable', n, 3.35, -3.7, Math.PI / 2, .68, 24, R.living);
    for (const [du, dv, a] of [[-.66, 0, -Math.PI / 2], [.66, 0, Math.PI / 2]]) copy('diningChair', n, 3.35 + du, -3.7 + dv, a, 1, 6, R.living);
    add('plant6', n, 1.15, -6.2, 0, plant(1.2), 8, R.living);
    // bedroom
    copy('doubleBed', n, 7.65, -4.55, 3 * Math.PI / 2, 1, 46, R.bedroom, 0, { tint: '#e2dfd7' });
    copy('nightstand', n, 8.9, -5.9, yl, 1, 8, R.bedroom);
    copy('nightstand', n, 8.9, -3.2, yl, 1, 8, R.bedroom);
    add('wardrobe6', n, 6.95, -1.85, yr, wardrobeProp(1.8, 2.3, '#eceae5', true), 64, R.bedroom);
    add('desk6', n, 5.55, -6.2, yR, simple([[.5, .05, 1.05, 0, .74, 0, '#d9bc92'], [.04, .72, .5, 0, .36, 0, '#3f4043'], [.04, .72, .04, 0, .36, -.48, '#3f4043'], [.04, .72, .04, 0, .36, .48, '#3f4043']], .6), 18, R.bedroom);
    // bathroom
    copy('shower', n, -0.35, -3.95, 0, .95, 22, R.bath);
    copy('toilet', n, 0.05, -1.85, yr, 1, 18, R.bath);
    copy('vanity', n, -0.52, -2.95, yR, .9, 15, R.bath);
    bathroomExtras(n, -0.76, -2.95, yR, R.bath, { tu: 0, tv: 0 });
    // east gable balcony: bistro set in the north end, plant in the south corner, doorway left clear
    bistroSet(n, 10.26, -5.86, T, 9.68, -5.86, Math.PI / 2);
    add('terracePlant6a', n, 10.28, -4.0, 0, pottedBush(.38, .27), 11, T);
  }

  // ================================================================ FLOOR 7 — attic (44 m², 7th floor listing/photos)
  {
    const n = 7, R = P.APTS[7].rooms.reduce((m, r) => (m[r.name] = r.rect, m), {});
    const T = P.TERRACE_7;
    // living with kitchenette + dark wood table + grey loveseat
    add('kitchen7', n, -3.0, -2.0, Math.PI / 2, kitchenWallUnits(1.8, '#efeeea', '#35373a'), 62, R.living);      // west wall, entry to the bedroom clear
    copy('diningTable', n, -0.95, -3.65, Math.PI / 2, .72, 30, R.living, 0, { tint: '#8a6a52' });
    for (const [du, dv, a] of [[-.64, 0, -Math.PI / 2], [.64, 0, Math.PI / 2], [0, -.78, 0]]) copy('diningChair', n, -0.95 + du, -3.65 + dv, a, 1, 6, R.living);
    copy('sofa', n, -0.35, -1.98, yr, .95, 36, R.living, 0, { tint: '#b8bec5' });
    add('plant7', n, 2.3, -4.7, 0, plant(1.25), 8, R.living);
    // bedroom: double bed, mirrored wardrobe, nightstand, desk under window
    copy('doubleBed', n, -5.65, -2.45, 3 * Math.PI / 2, 1, 45, R.bedroom, 0, { tint: '#e6e3dc' });
    add('wardrobe7', n, -3.42, -4.35, -Math.PI / 2, wardrobeProp(1.25, 2.25, '#eeede9', true), 55, R.bedroomNorth);
    add('desk7', n, -4.25, -4.95, yB, simple([[.95, .05, .42, 0, .74, 0, '#d5b98f'], [.05, .72, .4, -.42, .36, 0, '#e6e4df'], [.05, .72, .04, .42, .36, 0, '#e6e4df']], .6), 16, R.bedroomNorth);
    // en-suite bathroom
    copy('shower', n, -6.35, -4.78, 0, .86, 21, R.ensuite);
    copy('toilet', n, -6.42, -3.95, yR, .95, 17, R.ensuite);
    copy('vanity', n, -5.55, -3.65, yr, .8, 14, R.ensuite);
    bathroomExtras(n, -5.55, -3.43, yr, R.ensuite, { tu: 0, tv: 0 });
    // wrap-around terrace: white chair + little table, plants, AC unit, storage cabinet
    add('terraceTable7', n, -0.8, -6.6, 0, simple([[.55, .04, .55, 0, .68, 0, '#eceae2'], [.04, .66, .04, 0, .34, 0, '#d7d4c9'], [.36, .03, .36, 0, .02, 0, '#d7d4c9']], .6), 9, T.north);
    add('terraceChair7a', n, 0.0, -6.65, yl, simple([[.42, .035, .42, 0, .44, 0, '#f1efe8'], [.42, .4, .03, 0, .66, -.19, '#f1efe8'], [.03, .43, .03, -.18, .22, -.18, '#e2dfd6'], [.03, .43, .03, .18, .22, -.18, '#e2dfd6'], [.03, .43, .03, -.18, .22, .18, '#e2dfd6'], [.03, .43, .03, .18, .22, .18, '#e2dfd6']], .55, .1), 5, T.north);
    add('terracePlant7a', n, -7.9, -7.75, 0, pottedBush(.6, .55), 15, T.north);
    add('terracePlant7b', n, -6.5, -7.8, 0, pottedBush(.55, .5), 14, T.north);
    add('terracePlant7c', n, 7.9, -7.6, 0, pottedBush(.65, .55), 15, T.north);
    add('terracePlant7d', n, 7.9, -4.8, 0, pottedBush(.55, .5), 14, T.east);
    add('terracePot7e', n, 4.6, -1.95, 0, pottedBush(.45, .4, '#9a6c52'), 12, T.east);
    acUnit(n, 6.2, -5.38, 0, T.north, .28);
    add('terraceCab7', n, 4.9, -5.45, 0, simple([[.9, 1.55, .42, 0, .775, 0, '#dfdbcf'], [.82, .06, .44, 0, 1.55, 0, '#c9c5b9'], [.03, .25, .03, .3, .8, .22, '#8f8c84']], .7), 30, T.north);
  }

  return placed;
}
