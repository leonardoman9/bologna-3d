import * as THREE from 'three';
import { at, local } from '../lib/bridge-plan.js';
import { field, Splats, paintFar, paintStill, paintNear, lightList } from '../lib/lights.js';
import { lampModels, glowPoints, CAR_LOOK } from '../lib/lights-models.js';
import { Fallers, part } from '../lib/fallers.js';
import { wetStreaks } from '../lib/wet-streaks.js';
import { mistHalos } from '../lib/mist-halos.js';
import { lampShadows } from '../lib/lamp-shadows.js';
// Night in the city: street lamps (posts, lit streets, glitter from afar), the shared lights of other layers, the clock.
const WARM = [1, .73, .44], SODIUM = [1, .44, .12], STRIDE = 7, CELL = 250;
// per lamp type: head distance from the post along the arm, brightness, reach
const TYPE = [{ arm: 1.7, k: 1, R: 26 }, { arm: .62, k: .8, R: 15 }, { arm: 0, k: 1, R: 22 }, { arm: 0, k: .6, R: 15 }, { arm: 1.5, k: 1.25, R: 28 }, { arm: 0, k: 1.3, R: 30 }];
// What a snapped post is made of for the physics (lib/lights-parts.js): t = lamp type, h = its height
function shape(t, h) {
  if (t === 5) { const k = h / 12; return [part(-.15, 0, -.15, .15, 11.7*k, .15), part(-.8, 11.7*k, -.8, .8, 12.05*k, .8)]; }
  if (t === 3) { const k = h / 4.2; return [part(-.07, 0, -.07, .07, 3.95*k, .07), part(-.13, 0, -.13, .13, .5*k, .13), part(-.2, 3.95*k, -.2, .2, 4.6*k, .2)]; }
  const k = h / 8, a = [part(-.08, 0, -.08, .08, 7.3*k, .08), part(-.12, 0, -.12, .12, .9*k, .12)];
  for (const s of t === 4 ? [1, -1] : [1]) a.push(part(-.05, 7.75*k, Math.min(0, -1.25*s), .05, 8.05*k, Math.max(0, -1.25*s)), part(-.13, 8.02*k, Math.min(-1.2*s, -1.97*s), .13, 8.16*k, Math.max(-1.2*s, -1.97*s)));
  return a;
}
// Flood-lit monuments: x, z, radius, height
const FLOODS = [[299, -51, 19, 75], [16, 70, 44, 42], [-27, -52, 9, 8], [42, -60, 16, 45], [-1046, 365, 14, 14], [140, -1142, 16, 15], [201, -1118, 14, 14], [1137, 416, 14, 16], [419, 918, 14, 14], [-1253, -605, 14, 15], [-1202, -372, 13, 12], [-771, -949, 14, 15], [1066, -514, 14, 9], [770, -925, 14, 9], [-494, -59, 11, 12], [689, -47, 11, 12], [540, -207, 30, 45], [336, -66, 22, 45], [4, -221, 34, 45], [59, -188, 9, 60], [139, -245, 9, 55], [107, -155, 9, 55]];
// Big squares have projectors on the roofs around them: x, height, z, reach, brightness
const AREAS = [[-8, 15, 6, 62, .38], [-22, 14, -45, 40, .32], [-1, 12, 45, 45, .3], [262, 14, -55, 40, .3]];

const STREET = 1.7;      // how strong the street lamps are at night: pools of light with dark between them, and room above them for headlamps and fires
export async function add(ctx) {
  const { scene, camera, renderer, geo, uniforms } = ctx;
  clockUI(ctx);
  // ---- shared lights: ctx.lights.add({x, y, z, color, intensity, radius, night}) -> handle. Move a light by writing
  // handle.x/y/z. Optional: yaw + spread (radians) make a beam such as a headlight, glow = size of the halo in metres (default 0: ask for one only where a lamp is modelled), on = false switches off.
  const list = lightList(ctx).list;
  const streaks = ctx.streaks = wetStreaks(ctx);      // lamps and headlights drawn out on the wet road
  const halos = ctx.halos = mistHalos(ctx);      // and their wide glow in a foggy night

  const mist = { value: 0 }, grow = { value: 1.6 }, cap = { value: 260 };      // the haloes spread in fog and rain (less and smaller on the lowest quality)
  const MAX = ctx.touch ? 256 : 1024, moving = new Splats(MAX), resting = new Splats(MAX), movingGlow = glowPoints(MAX, uniforms.uNight, mist, grow, cap); scene.add(movingGlow.mesh);
  // the lamps of the cars far off, real (lib/car-lamps.js) and pretend (lib/far-traffic.js), filled by layers/traffic.js; one draw call
  const carPoints = ctx.carPoints = Object.assign(glowPoints(2048, uniforms.uNight, mist, grow, cap, CAR_LOOK), { mist }); carPoints.mesh.visible = false; scene.add(carPoints.mesh);

  // ---- street lamps
  let lamps = [], n = 0, still = null, glow = null, models = null; const cells = new Map(), hx = [], hy = [], hz = [], hk = [], fallen = new Map(), gone = new Set(), fallers = new Fallers(ctx, 20);
  // On the Matteotti bridge the lamps stand between roadway and cycle path
  try { lamps = (await ctx.json('lamps')).lamps; n = lamps.length / STRIDE; for (let j = 0; j < lamps.length; j += STRIDE) { const [u, w] = local(lamps[j+1]/10, lamps[j+2]/10); if (u > 5 && u < 210 && w < -10 && w > -15) { const q = at(u, -10.58); lamps[j+1] = q[0]*10; lamps[j+2] = q[1]*10; } } } catch (e) { console.warn('street lamps', e.message); }
  if (n) {
    still = new Splats(n + AREAS.length); glow = glowPoints(n, uniforms.uNight, mist, grow, cap);
    for (let i = 0; i < n; i++) {
      const j = i * STRIDE, T = TYPE[lamps[j] & 7], orange = lamps[j] > 7, x = lamps[j+1] / 10, z = lamps[j+2] / 10, yaw = lamps[j+3] / 64 * Math.PI * 2, y = lamps[j+4] / 10 + (geo.roadFloor?.(x, z) || 0), c = orange ? SODIUM : WARM;
      const v = Math.abs(Math.sin(i * 12.9898) * 43758.5) % 1, k = T.k * (.85 + .3 * v), g = c[1] * (.92 + .16 * v), b = c[2] * (.8 + .5 * v);   // no two lamps are quite the same
      hx[i] = x - Math.sin(yaw) * T.arm; hz[i] = z - Math.cos(yaw) * T.arm; hy[i] = y; hk[i*4] = k; hk[i*4+1] = c[0] * k; hk[i*4+2] = g * k; hk[i*4+3] = b * k;
      still.push(hx[i], y, hz[i], T.R, c[0] * k, g * k, b * k); glow.push(hx[i], y - .1, hz[i], T.k, c[0], g, b, v);
      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`, q = cells.get(key); q ? q[1] = i + 1 : cells.set(key, [i, i + 1]);
    }
    for (const [x, y, z, R, k] of AREAS) still.push(x, y, z, R, k, k * .74, k * .47);
    still.upload(); glow.upload(); scene.add(glow.mesh); models = lampModels(scene, uniforms.uNight);
  }
  // the shadows the lamps that are standing throw under people and vehicles (lib/lamp-shadows.js)
  const reachOf = Float32Array.from({ length: n }, (_, i) => TYPE[lamps[i * STRIDE] & 7].R);
  const shadows = n ? lampShadows(ctx, { n, x: hx, y: hy, z: hz, R: reachOf, alive: i => !gone.has(i) && !fallen.has(i) }) : null; ctx.lampsNear = shadows?.near; ctx.lampShadows = shadows;
  // Light spilling out of the lit porticoes onto the pavement, one soft patch every second arch, computed as tiles load
  const spill = new Splats(6000), spills = new Map(), posts = new Set(); let spillStale = false;
  function porticoes(k, t) {
    const a = []; for (const b of t.b) b.p.forEach((r, ri) => { const w = b.w[ri]; for (let i = 0; i < r.length; i++) { if (w[i] !== '1') continue; const p = r[i], q = r[(i+1)%r.length], dx = q[0]-p[0], dz = q[1]-p[1], L = Math.hypot(dx, dz), m = Math.round(L / 7.4); for (let s = 0; s < m; s++) { const f = (s+.5)/m; a.push(p[0]+dx*f+dz/L*.6, p[1]+dz*f-dx/L*.6); } } });
    spills.set(k, a);
    if (posts.has(k)) return; posts.add(k); const [i, j] = k.split(',').map(Number);          // posts stop people, wall lanterns and hung lamps do not
    for (let c = 0; c < 4; c++) { const q = cells.get(`${i*2 + (c&1)},${j*2 + (c>>1)}`); if (q) for (let s = q[0]; s < q[1]; s++) { const t = lamps[s*STRIDE] & 7; if (t === 0 || t > 2) { const x=lamps[s*STRIDE+1]/10,z=lamps[s*STRIDE+2]/10; const p={x,z,r:.1,lamp:s}; geo.posts.add(x-.1,z-.1,x+.1,z+.1,p); } } }
  }
  const f = new THREE.Vector3(); let farDone = false, X = 1e9, Z = 0, S = 0, had = false, scan = 0, mx = 1e9, mz = 0, fx = 1e9, fz = 0;
  const near = FLOODS.map(q => ({ q, d: 0 }));
  function floods() { for (const o of near) o.d = Math.hypot(o.q[0] - camera.position.x, o.q[1] - camera.position.z) - o.q[3] * 8; near.sort((a, b) => a.d - b.d); for (let i = 0; i < 8; i++) { const q = near[i].q, o = (i >> 2) * 16 + (i & 3); field.flood[o] = q[0]; field.flood[o+4] = q[1]; field.flood[o+8] = 1 / (q[2] * q[2]); field.flood[o+12] = 2.2 / q[3]; } }
  function stand() {                             // posts and lanterns around the player
    const p = ctx.focus, high = ctx.mode === 'fly' && camera.position.y > 260, base = [90, 160, 260][ctx.quality] ?? 260, R = ctx.gfx ? Math.max(base * .35, Math.min(base * 1.4, base * ctx.gfx.rangeFactor())) : base; models.begin(); streaks.begin(); halos.begin(); for (const q of fallen.values()) q.slot = -1;
    if (!high) for (let i = Math.floor((p.x-R)/CELL); i <= Math.floor((p.x+R)/CELL); i++) for (let j = Math.floor((p.z-R)/CELL); j <= Math.floor((p.z+R)/CELL); j++) { const q = cells.get(`${i},${j}`); if (!q) continue;
      for (let s = q[0]; s < q[1]; s++) { if (gone.has(s)) continue; const o = s*STRIDE, x = lamps[o+1]/10, z = lamps[o+2]/10; if ((x-p.x)**2 + (z-p.z)**2 >= R*R) continue; const q = fallen.get(s); if (!q) streaks.add(s, hx[s], hy[s], hz[s], hk[s*4] * .8, hk[s*4+1] / hk[s*4], hk[s*4+2] / hk[s*4], hk[s*4+3] / hk[s*4], geo.roadFloor?.(x, z) || 0, (x-p.x)**2 + (z-p.z)**2); if (!q) halos.add(s, hx[s], hy[s], hz[s], hk[s*4+1] / hk[s*4], hk[s*4+2] / hk[s*4], hk[s*4+3] / hk[s*4], geo.roadFloor?.(x, z) || 0, (x-p.x)**2 + (z-p.z)**2, (lamps[o] & 7) === 1); if (q) q.slot = models.fall(lamps[o] & 7, q.rec, lamps[o+4]/10); else models.put(lamps[o] & 7, x, z, lamps[o+3]/64*Math.PI*2, lamps[o+4]/10, lamps[o+5]/10, lamps[o+6]/10, geo.roadFloor?.(x, z) || 0); } }
    models.end();
  }
  ctx.bus.on('crash', e => {
    const post=e.post, i=post?.lamp;
    if (i===undefined || fallen.has(i) || e.speed*e.mass < 4200 || !still || !glow) return;
    const o=i*STRIDE, t=lamps[o]&7, h=lamps[o+4]/10, x=lamps[o+1]/10, z=lamps[o+2]/10, q={slot:-1,rec:null}; fallen.set(i,q);
    q.rec=fallers.drop({x,z,yaw:lamps[o+3]/64*Math.PI*2,lift:geo.roadFloor?.(x,z)||0},shape(t,h),t===3?90:160,e,rec=>{if(q.slot>=0)models.move(t,q.slot,rec,h);},()=>ctx.audio?.play?.('crash',.6,{x,z}));
    post.r=-99;post.off=true;ctx.fx?.sparks(post.x,.3,post.z,-e.nx,-e.nz,12,5);ctx.audio?.play?.('snap',.9,post);
    still.col.array.fill(0,i*4,i*4+3);still.upload();const info=glow.mesh.geometry.getAttribute('info');info.array.fill(0,i*4,i*4+3);info.needsUpdate=true;
    S=0;farDone=false;mx=1e9;ctx.shadowsDirty=true;stand();
    ctx.bus.emit('propbreak',{x:post.x,z:post.z,type:'lamp',speed:e.speed});
  });
  ctx.lights.fallen=fallen;
  // wall lanterns and hung lamps have no post to snap: a blast tears them off (types 1 and 2)
  ctx.lights.blast = (bx, by, bz, r = 6) => {
    let any = false; if (!still || !glow) return;
    for (let i = Math.floor((bx-r)/CELL); i <= Math.floor((bx+r)/CELL); i++) for (let j = Math.floor((bz-r)/CELL); j <= Math.floor((bz+r)/CELL); j++) { const c = cells.get(`${i},${j}`); if (!c) continue;
      for (let s = c[0]; s < c[1]; s++) { const o = s*STRIDE, t = lamps[o]&7; if ((t !== 1 && t !== 2) || gone.has(s)) continue;
        const yaw = lamps[o+3]/64*Math.PI*2, arm = TYPE[t].arm, x = lamps[o+1]/10 - Math.sin(yaw)*arm, z = lamps[o+2]/10 - Math.cos(yaw)*arm, y = lamps[o+4]/10;
        if (Math.hypot(x-bx, z-bz, (y-by)*.6) > r) continue; gone.add(s); any = true;
        still.col.array.fill(0,s*4,s*4+3); still.upload(); const info = glow.mesh.geometry.getAttribute('info'); info.array.fill(0,s*4,s*4+3); info.needsUpdate = true;
        ctx.fittings?.drop({ kind: 'lantern', x, y, z, w: .4, h: .5, d: .4, yaw, nx: -Math.sin(yaw), nz: -Math.cos(yaw), mass: 14 });
      } }
    if (any) { S = 0; farDone = false; mx = 1e9; ctx.shadowsDirty = true; stand(); ctx.audio?.play?.('snap', .9, { x: bx, z: bz }); }
  };
  // Most lights of the layers never move: those that have not changed for a second are painted once with the street lamps,
  // at most once a second, instead of on every frame
  let restale = false, restWait = 0;
  const same = h => { const k = h.on && h.night && !h.spread ? h.x + h.z * 1.37 + h.y * 7.3 + h.radius * 3.1 + h.intensity * 11.7 + h.r * 2.3 + h.g * 5.9 + h.b * 13.1 : NaN; const ok = k === h.sum; h.sum = k; return ok; };
  function settle(dt) {
    restale = false; restWait -= dt; let fresh = false;
    for (let i = 0; i < list.length; i++) { const h = list[i]; if (!same(h)) { h.quiet = 0; if (h.painted) { h.painted = false; restale = true; } continue; } if (!h.painted && (h.quiet += dt) > 1) fresh = true; }
    if (lightList(ctx).left) { lightList(ctx).left = false; restale = true; }      // a painted one was removed
    if (fresh && restWait <= 0) restale = true; if (restale) restWait = 1;
  }
  function rest() { resting.n = 0; for (let i = 0; i < list.length; i++) { const h = list[i]; if (!(h.quiet > 1) || !h.on) continue; h.painted = true; if (Math.abs(h.x - X) < S/2 + h.radius && Math.abs(h.z - Z) < S/2 + h.radius) resting.push(h.x, h.y, h.z, h.radius, h.r * h.intensity, h.g * h.intensity, h.b * h.intensity); } resting.upload(); }
  // Called by main.js once everything has moved: the lights of the other layers and those that move with things (lib/near-lights.js)
  // are painted on top of the still lamps. By day the map is empty and read by nobody, but for the second an explosion lasts.
  let sharp = 0, flash = false; const farX = field.b[0];
  ctx.near.update = dt => {
    const N = ctx.near, on = sharp; N.choose(dt); const day = !(on > 0) && N.day;
    if (day !== flash) { flash = day; field.b[0] = day ? 1e7 : farX; if (day) { const q = 40; X = Math.round(ctx.focus.x / q) * q; Z = Math.round(ctx.focus.z / q) * q; paintStill(renderer, [], X, Z, 640); S = 0; } else field.a[3] = 0; }
    if (day) field.a[3] = 5;
    const reach = (S || 640) / 2;
    moving.n = 0; movingGlow.n = 0; const c = camera.position; N.paint(moving, on);
    for (let i = 0; i < list.length; i++) { const h = list[i]; if (!h.on) continue; const k = h.night ? on : 1; if (k <= 0) continue;
      if (on > 0 && !h.painted && Math.abs(h.x - X) < reach + h.radius && Math.abs(h.z - Z) < reach + h.radius) moving.push(h.x, h.y, h.z, h.radius, h.r * h.intensity, h.g * h.intensity, h.b * h.intensity, h.spread ? Math.cos(h.spread) : 0, -Math.sin(h.yaw), -Math.cos(h.yaw));
      if (h.glow > 0 && Math.abs(h.x - c.x) + Math.abs(h.z - c.z) < 2500) movingGlow.push(h.x, h.y, h.z, h.glow * k, h.r, h.g, h.b, 2); }
    movingGlow.upload(); movingGlow.mesh.visible = movingGlow.n > 0;
    if ((on > 0 || day) && (had || moving.n)) { had = moving.n > 0; moving.upload(); paintNear(renderer, moving); }
  };
  return dt => {
    shadows?.update(Math.min(dt, .05));
    if (fallers.live.length) { fallers.step(Math.min(dt, .05)); if (!fallers.live.length) ctx.shadowsDirty = true; }
    const night = uniforms.uNight.value, on = THREE.MathUtils.smoothstep(night, .3, .75), p = ctx.focus;
    const up = ctx.mode === 'walk' ? 0 : camera.position.y; field.a[3] = on * STREET * (1 + Math.min(1.6, up / 700)); field.b[3] = on * 1;   // seen from high up the pools shrink to nothing, so they get brighter
    if (models && (Math.hypot(p.x - mx, p.z - mz) > 15 || (scan += dt) > 1)) { if (Math.hypot(p.x - mx, p.z - mz) > 15) { mx = p.x; mz = p.z; stand(); } scan = 0; }
    if (spills.size < ctx.tiles.subs.size) for (const [k, t] of ctx.tiles.subs) if (!spills.has(k)) { porticoes(k, t); spillStale = true; break; }       // one tile per frame (porticoes records every tile it sees)
    const drawn = renderer.getPixelRatio() * (ctx.fine && ctx.upscale || 1), pr = drawn * innerHeight / 2 / Math.tan(camera.fov * Math.PI / 360);
    if (glow) { glow.mesh.visible = night > .2; glow.scale(pr, drawn); } movingGlow.scale(pr, drawn); carPoints.scale(pr, drawn);
    const W = ctx.weather; mist.value = !W || ctx.indoor || ctx.deep || ctx.mode !== 'walk' || geo.indoors(p.x, p.z) ? 0 : Math.max(W.now.fog > .45 ? W.now.fog : 0, Math.min(.35, W.rain));
    const low = ctx.quality === 0; grow.value = low ? .5 : 1.6; cap.value = low ? 110 : 260;
    if (Math.hypot(camera.position.x - fx, camera.position.z - fz) > 60) { fx = camera.position.x; fz = camera.position.z; floods(); }
    // The sharp light map covers what the camera looks at and is repainted only when that moves away
    if (on > 0 && still) {
      if (!farDone) { farDone = true; paintFar(renderer, [still]); }
      const h = ctx.mode === 'walk' ? 0 : camera.position.y, size = h < 140 ? 640 : h < 320 ? 1280 : 2560, q = size / 16; camera.getWorldDirection(f).setY(0).normalize();
      const cx = (ctx.mode === 'walk' ? camera.position.x : p.x) + f.x * size * .2, cz = (ctx.mode === 'walk' ? camera.position.z : p.z) + f.z * size * .2;
      settle(dt);
      if (size !== S || Math.hypot(cx - X, cz - Z) > size * .1 || (spillStale && scan === 0) || restale) {
        X = Math.round(cx / q) * q; Z = Math.round(cz / q) * q; S = size; spillStale = false; had = true;
        spill.n = 0; for (const [k, a] of spills) { const c = k.indexOf(','), i = +k.slice(0, c) * 500, j = +k.slice(c + 1) * 500; if (i > X + S/2 || i + 500 < X - S/2 || j > Z + S/2 || j + 500 < Z - S/2) continue; for (let s = 0; s < a.length; s += 2) spill.push(a[s], 3, a[s+1], 7, .22, .13, .06); }
        rest(); spill.upload(); paintStill(renderer, [still, spill, resting], X, Z, S);
      }
    }
    streaks.update(dt, on);
    ctx.mistNight = mist.value * THREE.MathUtils.smoothstep(night, .3, .6);      // thick air after dark (lib/near-lights.js)
    halos.update(dt, ctx.mistNight);
    sharp = on;
  };
}

// The clock follows the city's time and still belongs to the user's hand
function clockUI(ctx) {
  const time = document.getElementById('time'), hour = document.getElementById('hour'), box = document.getElementById('clock'); if (!time || !box) return;
  time.min = 0; time.max = 24; time.step = .05;
  const css = document.createElement('style'); css.textContent = '#play { width: 40px; min-width: 40px; padding: 0; display: grid; place-items: center; } #play svg { width: 16px; height: 16px; fill: currentColor; } #tools { gap: 6px; } @media (max-width: 640px) { #tools #play { order: 1; padding: 0; } #clock { flex: 1 1 60% !important; } }'; document.head.append(css);
  const b = document.createElement('button'); b.id = 'play'; b.type = 'button'; box.before(b);
  const icon = () => { const p = ctx.clock.playing; b.innerHTML = p ? '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 2h4v12H3zM9 2h4v12H9z"/></svg>' : '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.5v13L14 8z"/></svg>'; b.title = p ? 'Stop time' : 'Let time pass'; b.setAttribute('aria-label', b.title); shown = p; };
  let shown = null, held = false, idle = 0, last = -1; b.addEventListener('click', () => { ctx.clock.playing = !ctx.clock.playing; icon(); }); icon();
  // While the thumb is held (or was just moved with the arrow keys) the clock waits, so it never pulls away from the hand
  time.addEventListener('pointerdown', () => { held = true; }); for (const n of ['pointerup', 'pointercancel', 'blur']) addEventListener(n, () => { held = false; });
  time.addEventListener('input', () => { idle = performance.now(); });
  const refresh = () => {
    const hold = ctx.clock.held = held || performance.now() - idle < 700; if (ctx.clock.playing !== shown) icon(); if (hold) return;
    const m = Math.floor(ctx.time * 12 + 1e-6); if (m === last && Math.abs(+time.value - ctx.time) < .1) return; last = m;     // the label moves in steps of five minutes, as when dragging
    time.value = ctx.time; hour.textContent = `${String(Math.floor(m / 12) % 24).padStart(2, '0')}:${String(m % 12 * 5).padStart(2, '0')}`; time.setAttribute('aria-valuetext', hour.textContent);
  };
  setInterval(refresh, 100);
}
