import * as THREE from 'three';
// The Santuario della Madonna di San Luca, the arch of the Meloncello and the portico that climbs between them.
// Simple shapes with the right proportions and colours; everything is one geometry per model, coloured by vertex.
const col = h => new THREE.Color(h);
const BRICK = col('#bd7356'), OCHRE = col('#d6a176'), CREAM = col('#ead2ad'), TILE = col('#b57355'), LEAD = col('#7f8d86'), DARK = col('#2a211c'), PAVE = col('#9b8a78'), VAULT = col('#e6d3b4'), SHADE = col('#8a5f43'), GOLD = col('#c9a04a');

class Shape {                                // collects coloured triangles
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  tri(a, b, c, k, n) {                       // n: normals per corner for round shapes, otherwise flat
    const u = [b[0]-a[0], b[1]-a[1], b[2]-a[2]], v = [c[0]-a[0], c[1]-a[1], c[2]-a[2]], f = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]], l = Math.hypot(...f) || 1;
    [a, b, c].forEach((p, i) => { this.pos.push(...p); this.nor.push(...(n ? n[i] : [f[0]/l, f[1]/l, f[2]/l])); this.col.push(k.r, k.g, k.b); });
  }
  quad(a, b, c, d, k, n) { this.tri(a, b, c, k, n && [n[0], n[1], n[2]]); this.tri(a, c, d, k, n && [n[0], n[2], n[3]]); }
  box(x, y, z, w, h, d, k, ry = 0, open = false) { // centre of the base; open: no underside
    const c = Math.cos(ry), s = Math.sin(ry), P = (i, j, m) => { const X = i*w/2, Z = m*d/2; return [x + X*c + Z*s, y + j*h, z - X*s + Z*c]; };
    this.quad(P(-1,0,1), P(1,0,1), P(1,1,1), P(-1,1,1), k); this.quad(P(1,0,-1), P(-1,0,-1), P(-1,1,-1), P(1,1,-1), k); this.quad(P(1,0,1), P(1,0,-1), P(1,1,-1), P(1,1,1), k); this.quad(P(-1,0,-1), P(-1,0,1), P(-1,1,1), P(-1,1,-1), k); this.quad(P(-1,1,1), P(1,1,1), P(1,1,-1), P(-1,1,-1), k); if (!open && y) this.quad(P(-1,0,-1), P(1,0,-1), P(1,0,1), P(-1,0,1), k);
  }
  // Turned shape on an ellipse: list of [radius factor, height]; rx, rz half axes
  turn(x, z, rx, rz, prof, k, n = 32, a0 = 0, a1 = Math.PI*2) {
    const at = (f, y, t) => [x + Math.cos(t)*rx*f, y, z + Math.sin(t)*rz*f];
    for (let j = 1; j < prof.length; j++) { const [f0, y0, own] = prof[j-1], [f1, y1] = prof[j], dy = y1 - y0, df = (f0 - f1) * (rx + rz)/2, L = Math.hypot(dy, df) || 1, K = own || k;
      for (let i = 0; i < n; i++) { const t0 = a0 + (a1-a0)*i/n, t1 = a0 + (a1-a0)*(i+1)/n, N = t => { const cx = Math.cos(t)/rx, cz = Math.sin(t)/rz, l = Math.hypot(cx, cz); return [cx/l*dy/L, df/L, cz/l*dy/L]; }, n0 = N(t0), n1 = N(t1);
        this.quad(at(f0, y0, t1), at(f0, y0, t0), at(f1, y1, t0), at(f1, y1, t1), K, [n1, n0, n0, n1]); } }
  }
  // Wall with one round arch: in the plane through (x, z) along u, from -w/2 to w/2, thickness d towards n
  arch(o, u, w, h, open, spring, d, k, inner = k, seg = 8, floor = 0) {
    const n = [-u[1], u[0]], P = (a, y, t) => [o[0] + u[0]*a + n[0]*t, y, o[1] + u[1]*a + n[1]*t], r = open/2;
    for (const [t, s] of [[0, 1], [d, -1]]) { const q = (a, b, c, e) => s > 0 ? this.quad(a, b, c, e, k) : this.quad(e, c, b, a, k);
      q(P(-r, floor, t), P(-w/2, floor, t), P(-w/2, h, t), P(-r, h, t)); q(P(w/2, floor, t), P(r, floor, t), P(r, h, t), P(w/2, h, t));
      for (let i = 0; i < seg; i++) { const a0 = Math.PI*i/seg, a1 = Math.PI*(i+1)/seg, x0 = Math.cos(a0)*r, x1 = Math.cos(a1)*r; q(P(x0, spring + Math.sin(a0)*r, t), P(x1, spring + Math.sin(a1)*r, t), P(x1, h, t), P(x0, h, t)); } 
      q(P(r, spring, t), P(r, spring, t), P(r, h, t), P(r, h, t)); }
    this.quad(P(r, floor, 0), P(r, floor, d), P(r, spring, d), P(r, spring, 0), inner); this.quad(P(-r, floor, d), P(-r, floor, 0), P(-r, spring, 0), P(-r, spring, d), inner);
    for (let i = 0; i < seg; i++) { const a0 = Math.PI*i/seg, a1 = Math.PI*(i+1)/seg; this.quad(P(Math.cos(a0)*r, spring + Math.sin(a0)*r, 0), P(Math.cos(a0)*r, spring + Math.sin(a0)*r, d), P(Math.cos(a1)*r, spring + Math.sin(a1)*r, d), P(Math.cos(a1)*r, spring + Math.sin(a1)*r, 0), inner); }
    for (const [a, s] of [[-w/2, 1], [w/2, -1]]) s > 0 ? this.quad(P(a, floor, 0), P(a, floor, d), P(a, h, d), P(a, h, 0), k) : this.quad(P(a, floor, d), P(a, floor, 0), P(a, h, 0), P(a, h, d), k);
  }
  geometry(anchor) {
    const g = new THREE.BufferGeometry(), n = this.pos.length/3; g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (anchor) { const a = new Float32Array(n*2); for (let i = 0; i < n; i++) { a[i*2] = anchor[0]; a[i*2+1] = anchor[1]; } g.setAttribute('aAnchor', new THREE.BufferAttribute(a, 2)); } return g;
  }
}

const C = [-3569.5, 1629.5];                 // centre of the church
function church(ring) {
  const S = new Shape(), [x, z] = C;
  // Lower buildings round the church, on their real outline
  const H = 11; ring.forEach((a, i) => { const b = ring[(i+1) % ring.length]; S.quad([b[0], 0, b[1]], [a[0], 0, a[1]], [a[0], H, a[1]], [b[0], H, b[1]], OCHRE); S.quad([b[0], H, b[1]], [a[0], H, a[1]], [a[0], H+.5, a[1]], [b[0], H+.5, b[1]], CREAM); });
  for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(ring.map(p => new THREE.Vector2(...p)), [])) S.tri([ring[i][0], H+.5, ring[i][1]], [ring[k][0], H+.5, ring[k][1]], [ring[j][0], H+.5, ring[j][1]], TILE);
  // Great oval body with pilasters, cornice and tiled roof
  S.turn(x, z, 20.5, 15.8, [[1, 0], [1, 22.6, CREAM], [1.045, 22.9, CREAM], [1.05, 23.9, CREAM], [1.03, 24.1, TILE], [.5, 28.4]], BRICK, 48);
  for (let i = 0; i < 20; i++) { const t = (i+.5)/20*Math.PI*2, X = x + Math.cos(t)*20.6, Z = z + Math.sin(t)*15.9; S.box(X, 0, Z, 1.5, 22.6, 1.1, CREAM, -Math.atan2(Math.sin(t)/15.8, Math.cos(t)/20.5) + Math.PI/2); }
  for (let i = 0; i < 20; i++) { const t = i/20*Math.PI*2, X = x + Math.cos(t)*20.55, Z = z + Math.sin(t)*15.85; S.box(X, 14.6, Z, 1.7, 3.8, .5, DARK, -Math.atan2(Math.sin(t)/15.8, Math.cos(t)/20.5) + Math.PI/2); }
  // Apse towards the east
  S.turn(x + 27, z - .5, 8.6, 8.6, [[1, 0], [1, 17.6, CREAM], [1.06, 17.9, CREAM], [1.06, 18.6, TILE], [0, 21.6]], BRICK, 20); S.box(x + 20, 0, z - .5, 14, 18, 16, BRICK);
  // Drum, dome and lantern
  S.turn(x, z, 10, 10, [[1.08, 26.5, CREAM], [1.08, 28.6, CREAM], [1, 28.6], [1, 35.4, CREAM], [1.07, 35.7, CREAM], [1.07, 36.5, CREAM], [1, 36.6]], BRICK, 40);
  for (let i = 0; i < 12; i++) { const t = (i+.5)/12*Math.PI*2; S.box(x + Math.cos(t)*10, 28.6, z + Math.sin(t)*10, 1.1, 6.8, .8, CREAM, Math.PI/2 - t); const q = i/12*Math.PI*2; S.box(x + Math.cos(q)*9.95, 30, z + Math.sin(q)*9.95, 1.7, 3.9, .4, DARK, Math.PI/2 - q); }
  const dome = []; for (let i = 0; i <= 10; i++) { const t = i/10*1.4; dome.push([Math.cos(t), 36.6 + Math.sin(t)*10.4]); } S.turn(x, z, 10, 10, dome, LEAD, 40);
  for (let i = 0; i < 12; i++) { const t = (i+.5)/12*Math.PI*2, w = .35, u = [-Math.sin(t)*w, Math.cos(t)*w]; for (let j = 1; j < dome.length; j++) { const p = ([f, y], s) => [x + Math.cos(t)*(f*10+.22) + u[0]*s, y + .12, z + Math.sin(t)*(f*10+.22) + u[1]*s]; S.quad(p(dome[j-1], 1), p(dome[j-1], -1), p(dome[j], -1), p(dome[j], 1), CREAM); } }
  S.turn(x, z, 2, 2, [[1.25, 46.6, CREAM], [1.25, 47.3, CREAM], [.9, 47.3, CREAM], [.9, 51, CREAM], [1.2, 51.2, CREAM], [1.2, 51.6, LEAD], [.8, 52.9, LEAD], [.15, 54, GOLD], [.12, 55]], CREAM, 16);
  for (let i = 0; i < 6; i++) { const t = i/6*Math.PI*2; S.box(x + Math.cos(t)*1.72, 47.9, z + Math.sin(t)*1.72, .8, 2.5, .3, DARK, Math.PI/2 - t); }
  S.box(x, 55, z, .22, 2.4, .22, GOLD); S.box(x, 56.2, z, .22, .24, 1.4, GOLD);
  // Bell tower
  const bx = -3541.5, bz = 1638.5; S.box(bx, 0, bz, 6.4, 27, 6.4, BRICK, .1); S.box(bx, 27, bz, 7.2, .7, 7.2, CREAM, .1); S.box(bx, 27.7, bz, 5.8, 6, 5.8, BRICK, .1);
  for (const r of [.1, .1 + Math.PI/2]) { S.box(bx, 28.6, bz, 2.2, 3.8, 5.95, DARK, r); } S.box(bx, 33.7, bz, 6.6, .6, 6.6, CREAM, .1); S.turn(bx, bz, 4.4, 4.4, [[1, 34.3], [0, 38.5]], LEAD, 4, Math.PI/4 - .1, Math.PI*2.25 - .1); S.box(bx, 38.4, bz, .16, 1.8, .16, GOLD); S.box(bx, 39.4, bz, .16, .18, .9, GOLD);
  // West front: curved portico between two five-sided pavilions, and a gable above
  const arcade = [[-3601.5, 1614.2], [-3599.6, 1618.4], [-3598.6, 1623], [-3598.4, 1627.6], [-3598.8, 1632.2], [-3600, 1636.8], [-3602, 1641.4], [-3604.6, 1645.8]];
  for (let i = 1; i < arcade.length; i++) { const a = arcade[i-1], b = arcade[i], L = Math.hypot(b[0]-a[0], b[1]-a[1]), u = [(b[0]-a[0])/L, (b[1]-a[1])/L], m = [(a[0]+b[0])/2, (a[1]+b[1])/2]; S.arch(m, u, L, 9.2, 3.3, 5.2, -.9, OCHRE, CREAM, 10); S.box(m[0], 9.2, m[1], L + .3, .8, 1.5, CREAM, -Math.atan2(u[1], u[0]));
    S.quad([a[0]+1, 0, a[1]], [b[0]+1, 0, b[1]], [b[0]+1, 9, b[1]], [a[0]+1, 9, a[1]], SHADE); if (i % 2) S.box(m[0]+1, .03, m[1], 1.5, 3.4, .3, DARK, -Math.atan2(u[1], u[0]), true);      // back of the loggia, always in shade
    S.box(a[0]-.25, 0, a[1], 1, 9.2, 1, CREAM, -Math.atan2(u[1], u[0])); S.quad([a[0]-.6, 10, a[1]], [b[0]-.6, 10, b[1]], [b[0]+11, 12.4, b[1]], [a[0]+11, 12.4, a[1]], TILE); }
  for (const [px, pz, t] of [[-3596, 1610, .3], [-3602.5, 1652, -.3]]) { S.turn(px, pz, 6.6, 6.6, [[1, 0], [1, 10.4, CREAM], [1.08, 10.6, CREAM], [1.08, 11.4, TILE], [.25, 14.6, CREAM], [.25, 16, LEAD], [0, 17.4]], OCHRE, 5, t, t + Math.PI*2);
    for (let i = 0; i < 5; i++) { const q = t + (i+.5)/5*Math.PI*2, R = 6.6*Math.cos(Math.PI/5); S.box(px + Math.cos(q)*R, .03, pz + Math.sin(q)*R, 2.8, 5.4, .24, DARK, Math.PI/2 - q, true); S.box(px + Math.cos(q)*R, 7, pz + Math.sin(q)*R, 1.5, 1.9, .24, DARK, Math.PI/2 - q); } }
  S.box(-3589.6, 0, z, 2.4, 23, 15, BRICK); S.box(-3590, 23, z, 3, .8, 16, CREAM); S.tri([-3590.9, 23.8, z-7.6], [-3590.9, 23.8, z+7.6], [-3590.9, 28.4, z], BRICK); S.quad([-3591.2, 23.8, z+7.9], [-3587, 23.8, z+7.9], [-3587, 28.8, z], [-3591.2, 28.8, z], TILE); S.quad([-3587, 23.8, z-7.9], [-3591.2, 23.8, z-7.9], [-3591.2, 28.8, z], [-3587, 28.8, z], TILE);
  for (const d of [-6.6, -2.7, 2.7, 6.6]) S.box(-3590.9, 10, z+d, .6, 13, 1.2, CREAM); S.box(-3590.9, 13.5, z, .4, 5, 2.4, DARK); for (const d of [-4.6, 4.6]) S.box(-3590.9, 14, z+d, .4, 3.4, 1.4, DARK);
  return S.geometry(C);
}
// One bay of the portico, 1 m long (stretched by the instance), closed on +z. Local x along the way, floor at y = 0.
function bay(open) {
  const S = new Shape(), W = 2.05, h = open ? 6.6 : 4.35, sp = open ? 4.1 : 2.75, foot = -7; const L = open ? 7 : 4.05, sx = 1/L;       // built in metres, then squeezed to length 1
  S.arch([0, W], [1, 0], L, h, open ? L - 1.5 : 3.05, sp, .42, OCHRE, CREAM, 8);
  if (open) S.arch([0, -W], [1, 0], L, h, L - 1.5, sp, -.42, OCHRE, CREAM, 8); else { S.quad([-L/2, 0, -W], [L/2, 0, -W], [L/2, h, -W], [-L/2, h, -W], VAULT); S.quad([L/2, foot, -W-.4], [-L/2, foot, -W-.4], [-L/2, h, -W-.4], [L/2, h, -W-.4], OCHRE); S.box(-L/2, 0, -W+.12, .55, sp, .26, CREAM, 0, true); }
  S.box(-L/2, 0, W+.24, .62, h - .35, .5, CREAM, 0, true); S.box(0, h - .3, W+.3, L, .3, .55, CREAM); 
  S.quad([-L/2, h-.35, W], [-L/2, h-.35, -W], [L/2, h-.35, -W], [L/2, h-.35, W], VAULT);
  const e = W + .75, r = h + 1.25; S.quad([-L/2, h, e], [L/2, h, e], [L/2, r, 0], [-L/2, r, 0], TILE); S.quad([L/2, h, -e], [-L/2, h, -e], [-L/2, r, 0], [L/2, r, 0], TILE); S.quad([L/2, h, e], [-L/2, h, e], [-L/2, h, W], [L/2, h, W], CREAM);
  if (!open) { S.quad([-L/2, .03, W+.4], [L/2, .03, W+.4], [L/2, .03, -W], [-L/2, .03, -W], PAVE); S.quad([-L/2, foot, W+.42], [L/2, foot, W+.42], [L/2, .03, W+.42], [-L/2, .03, W+.42], OCHRE); }
  for (let i = 0; i < S.pos.length; i += 3) { S.pos[i] *= sx; } return S.geometry();
}
// Arch over the end of Via Saragozza: heavy lower storey with the street passing through, loggia above
function meloncello() {
  const S = new Shape(), x = -2545, z = 408.6, w = 8, d = 11.4;
  for (const [s, q] of [[-1, 1], [1, -1]]) { const X = x + s*w/2, u = [0, -s]; S.arch([X, z], u, d, 7.4, 6.4, 3.4, -.9, OCHRE, CREAM, 14); S.box(X + s*.15, 7.3, z, 1.1, .7, d + .8, CREAM); S.arch([X, z], u, d, 13, 3.2, 10.6, -.6, OCHRE, CREAM, 10, 8);
    for (const e of [-5.2, -4.1, 4.1, 5.2]) { S.box(X + s*.3, 0, z + e, .7, 7.3, .8, CREAM); S.box(X + s*.25, 8, z + e, .55, 4.6, .6, CREAM); } S.box(X + s*.1, 12.6, z, 1.2, .7, d + 1, CREAM);
    for (let i = 0; i < 12; i++) { const t = Math.PI*i/12, r = Math.PI*(i+1)/12, P = (a, o) => [X + s*o, 13.3 + Math.sin(a)*2.3, z + Math.cos(a)*3.8]; const a = P(t, .4), b = P(r, .4), c = [X + s*.4, 13.3, z]; s > 0 ? S.tri(c, a, b, OCHRE) : S.tri(c, b, a, OCHRE); s < 0 ? S.quad(P(t, -.4), P(r, -.4), b, a, CREAM) : S.quad(a, b, P(r, -.4), P(t, -.4), CREAM); } }
  S.quad([x-w/2, 7.4, z-d/2], [x+w/2, 7.4, z-d/2], [x+w/2, 7.4, z+d/2], [x-w/2, 7.4, z+d/2], VAULT); S.box(x, 7.45, z, w, .5, d, PAVE);
  for (const s of [-1, 1]) { S.box(x, 0, z + s*(d/2-.6), w-1, 7.4, 1.2, OCHRE); S.arch([x, z + s*d/2], [s, 0], w, 13, 3.4, 10.6, -.6, OCHRE, CREAM, 10, 8); }
  S.quad([x-w/2-.5, 13.2, z+d/2+.5], [x+w/2+.5, 13.2, z+d/2+.5], [x+w/2+.5, 15.4, z], [x-w/2-.5, 15.4, z], TILE); S.quad([x+w/2+.5, 13.2, z-d/2-.5], [x-w/2-.5, 13.2, z-d/2-.5], [x-w/2-.5, 15.4, z], [x+w/2+.5, 15.4, z], TILE);
  return S.geometry([x, z - 6]);
}

export function sanLuca(ctx, T) {
  const { scene, geo, uniforms } = ctx, m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = s => { s.uniforms.uNight = uniforms.uNight;     // floodlit after dark, as in reality
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb*vec3(1.,.74,.45)*uNight*.34;'); };
  const add = (g, x) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };

  // Buildings of the map that these models replace. The outline of the church stays solid for people walking.
  const LONG = p => { let a = 1e9, b = -1e9; for (const q of p) { a = Math.min(a, q[0]); b = Math.max(b, q[0]); } return b - a; }, mid = p => p.reduce((s, q) => [s[0]+q[0]/p.length, s[1]+q[1]/p.length], [0, 0]);
  const ours = p => { const [x, z] = mid(p); return (x < -3530 && x > -3612 && z > 1603 && z < 1662 && !(x > -3573 && z > 1660)) || (Math.hypot(x + 2545, z - 408) < 4 && LONG(p) < 12) || (LONG(p) > 900 && x < -2900 && x > -3500); };
  let built = false; const previousSift = ctx.sift; ctx.sift = (name, d) => {
    if (previousSift) d = previousSift(name, d);
    if (name.startsWith('t/')) for (const v of Object.values(d)) v.b = v.b.filter(b => { if (!ours(b.p[0])) return true; if (b.k === 'church' && LONG(b.p[0]) > 60 && !built) { built = true; geo.add([b]); const o = add(church(b.p[0])); T.settle(o); ctx.shadowsDirty = true; } return false; });
    else if (name === 'far') for (const [k, v] of Object.entries(d)) { const [i, j] = k.split(',').map(n => n * 500); v.b = v.b.filter(b => { const p = []; for (let q = 3; q < b.length; q += 2) p.push([b[q]/10 + i, b[q+1]/10 + j]); return !ours(p); }); }
    return d;
  };
  ctx.tiles.load(ctx.tiles.key(...C));       // the church is seen from half the city: do not wait for a visit
  T.settle(add(meloncello()), 0, 0, true);
  for (const s of [-1, 1]) { const z = 408.6 + s*5; geo.addWall([-2549.6, z - .8], [-2540.4, z - .8]); geo.addWall([-2549.6, z + .8], [-2540.4, z + .8]); for (const x of [-2549.6, -2540.4]) geo.addWall([x, z - .8], [x, z + .8]); }

  // The climbing portico. Its bays bend with the ground, like the real one.
  const P = T.meta.portico, bays = []; for (let i = 0; i < P.length; i += 5) bays.push(P.slice(i, i + 5));
  const shut = bay(false), gate = bay(true), o = new THREE.Object3D(), up = i => 7.4 * Math.max(0, 1 - i / 9);      // it starts at the upper floor of the arch and comes down to the hill
  const groups = []; for (let i = 0; i < bays.length; i += 110) groups.push(bays.map((b, k) => [b, k]).slice(i, i + 110).filter(([b]) => b[4] !== 2)); 
  const place = (list, g) => { const M = new THREE.InstancedMesh(g, m, list.length); list.forEach(([[x0, z0, x1, z1, side], k], i) => { const L = Math.hypot(x1-x0, z1-z0), flip = side === 1 ? -1 : 1; o.position.set((x0+x1)/2, up(k), (z0+z1)/2); o.rotation.set(0, Math.atan2(-(z1-z0)*flip, (x1-x0)*flip), 0); o.scale.set(L + .06, 1, 1); o.updateMatrix(); M.setMatrixAt(i, o.matrix); }); M.castShadow = M.receiveShadow = true; M.computeBoundingSphere(); scene.add(M); };
  for (const l of groups) place(l, shut); place(bays.map((b, k) => [b, k]).filter(([b]) => b[4] === 2), gate);
  bays.forEach(([x0, z0, x1, z1, side], k) => { const L = Math.hypot(x1-x0, z1-z0), n = [-(z1-z0)/L, (x1-x0)/L], at = (x, z, d) => [x + n[0]*d, z + n[1]*d];
    if (side === 2) { for (const s of [-1, 1]) { geo.addPost(...at(x0, z0, s*2.2), .45); geo.addPost(...at(x1, z1, s*2.2), .45); } return; }
    const a = at(x0, z0, side*2.25), b = at(x1, z1, side*2.25); geo.addWall(a, b); if (up(k) > .6) geo.addWall(at(x0, z0, -side*2.4), at(x1, z1, -side*2.4)); else geo.addPost(...at(x0, z0, -side*2.25), .34); });
}
