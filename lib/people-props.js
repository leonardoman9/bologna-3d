// What people walk, push or pull: dogs on a lead, bikes, prams, suitcases. One small mesh each, moved in the vertex shader.
// aB = (pivot height, pivot depth, how it moves, colour): 0 fixed, 1 wheel, 2 and 3 dog legs in opposite step, 4 tail, 5 head
import * as THREE from 'three';
import { DogView, BREEDS, breedOf } from './people-dogs.js';
import { Leashes } from './leash.js';
import { K } from './people-pose.js';
import { Parts, OUTFITS, JOINTS } from './people-body.js';
import { gaitBob, smooth } from './people-gait.js';
import { solveGrip } from './people-ik.js';
import { ROW } from './people-shader.js';
const N = 40, KINDS = ['dog', 'bike', 'pram', 'trolley'], TAU = Math.PI * 2;
const COAT = [0x3a2a1e, 0x1d1a18, 0xd8c7a6, 0xa9743f, 0xe9e4da, 0x7b5a3c, 0x8a8580], PAINT = [0x8a2f2a, 0x2f5a6e, 0x23262b, 0xb9b4a8, 0x3f5f45, 0xc99a3a], CASE = [0x23262b, 0x3a5a78, 0x8a2f3a, 0x5a6b5a, 0xb08a4a, 0x6d7278];
const ringZ = (n, y, z, rx, ry, x = 0) => Array.from({ length: n }, (_, k) => { const t = k / n * TAU; return [x + Math.sin(t) * rx, y + Math.cos(t) * ry, z]; });
const fix = c => () => [0, 0, 0, c];
function bar(P, a, b, r, m, n = 5) {                  // round bar between two points
  const d = new THREE.Vector3(b[0]-a[0], b[1]-a[1], b[2]-a[2]).normalize(), u = Math.abs(d.x) > .9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); u.cross(d).normalize(); const v = d.clone().cross(u);
  P.grid([a, b].map(p => Array.from({ length: n }, (_, k) => { const t = k / n * TAU, c = Math.cos(t) * r, s = Math.sin(t) * r; return [p[0] + u.x*c + v.x*s, p[1] + u.y*c + v.y*s, p[2] + u.z*c + v.z*s]; })), m, true, true);
}
function wheel(P, x, y, z, r, w, spokes) {
  const m = () => [y, z, 1, 1], n = 18, pt = (t, R, o) => [x + o, y + Math.cos(t) * R, z + Math.sin(t) * R];
  P.grid(Array.from({ length: n + 1 }, (_, k) => { const t = k / n * TAU; return [pt(t, r, 0), pt(t, r - w * .5, w * .5), pt(t, r - w, 0), pt(t, r - w * .5, -w * .5)]; }), m, false, false);
  for (let k = 0; k < spokes; k++) { const t = k / spokes * Math.PI, c = Math.cos(t) * (r - w), s = Math.sin(t) * (r - w); bar(P, [x, y - c, z - s], [x, y + c, z + s], .0035, () => [y, z, 1, 2], 3); }
}
function build(kind) {
  const P = new Parts(0);
  if (kind === 'dog') {
    P.grid([[.27, .335, .035, .05], [.24, .345, .075, .085], [.14, .345, .082, .092], [0, .335, .085, .098], [-.14, .335, .092, .115], [-.23, .355, .078, .10], [-.29, .385, .05, .065]].map(([z, y, rx, ry]) => ringZ(10, y, z, rx, ry)), fix(0), true, true);
    const h = c => () => [.42, -.26, 5, c]; P.grid([[-.22, .40, .055, .065], [-.29, .475, .05, .06], [-.33, .52, .052, .055]].map(([z, y, rx, ry]) => ringZ(9, y, z, rx, ry)), h(0), true, true);
    P.grid([[-.29, .545, .035, .035], [-.32, .55, .06, .058], [-.375, .545, .056, .052], [-.415, .525, .034, .034], [-.475, .512, .027, .025], [-.495, .512, .014, .014]].map(([z, y, rx, ry]) => ringZ(9, y, z, rx, ry)), h(0), true, true); P.box(0, .522, -.497, .022, .018, .012, h(1));
    for (const s of [-1, 1]) { P.grid([[.585, 1], [.54, .9], [.485, .35]].map(([y, k]) => [[-.012, -.024], [.012, -.024], [.012, .024], [-.012, .024]].map(([a, b]) => [s * (.055 + (.585 - y) * .12) + a, y, -.325 + b * k])), h(3), true, true); P.box(s * .034, .562, -.408, .012, .012, .008, h(1)); }
    for (const [x, z, b] of [[.05, -.19, 0], [-.05, -.19, 1], [.05, .21, 1], [-.05, .21, 0]]) { const m = () => [.33, z, b ? 3 : 2, 0], back = z > 0; P.tube([{ y: .36, x, z, rx: .034, f: back ? .06 : .042 }, { y: .25, x, z: z + (back ? .015 : 0), rx: .024, f: back ? .034 : .026 }, { y: .15, x, z: z + (back ? .04 : .004), rx: .016, f: .018 }, { y: .04, x, z: z + (back ? .012 : 0), rx: .015, f: .016 }, { y: .0, x, z: z - .012, rx: .021, f: .032 }], 7, m); }
    P.tube([{ y: .37, x: 0, z: .26, rx: .018, f: .018 }, { y: .44, z: .33, rx: .017, f: .017 }, { y: .52, z: .36, rx: .008, f: .008 }], 6, () => [.38, .26, 4, 0]); P.grid([[-.262, .44], [-.285, .455]].map(([z, y]) => ringZ(9, y, z, .057, .066)), h(4), false, false);
  } else if (kind === 'bike') {
    wheel(P, 0, .34, -.53, .34, .028, 7); wheel(P, 0, .34, .51, .34, .028, 7); const c = fix(0), d = fix(1), B = [0, .29, .08], S = [0, .80, .20], H = [0, .80, -.36], F = [0, .34, -.53], K = [0, .34, .51];
    bar(P, S, H, .015, c); bar(P, B, H, .017, c); bar(P, B, S, .015, c); for (const s of [-1, 1]) { bar(P, [s*.05, K[1], K[2]], [s*.02, S[1]-.06, S[2]], .009, c, 4); bar(P, [s*.05, K[1], K[2]], [s*.02, B[1], B[2]], .009, c, 4); bar(P, [s*.05, F[1], F[2]], [s*.03, .73, -.38], .011, c, 4); }
    bar(P, [0, .73, -.385], [0, .98, -.31], .014, fix(2)); bar(P, [-.27, 1.0, -.22], [-.05, .99, -.31], .012, fix(2)); bar(P, [.27, 1.0, -.22], [.05, .99, -.31], .012, fix(2)); bar(P, [-.05, .99, -.31], [.05, .99, -.31], .012, fix(2)); for (const s of [-1, 1]) bar(P, [s*.27, 1.0, -.22], [s*.265, 1.0, -.12], .017, d);
    bar(P, S, [0, .92, .225], .012, fix(2)); P.grid([[.08, .925, .02, .018], [.16, .94, .03, .022], [.27, .945, .075, .028], [.34, .945, .06, .02]].map(([z, y, a, b]) => ringZ(8, y, z, a, b)), d, true, true); bar(P, [-.05, .29, .08], [.05, .29, .08], .055, fix(2), 9); bar(P, [.09, .16, .02], [.09, .16, .10], .02, d, 4); bar(P, [-.09, .42, .02], [-.09, .42, .10], .02, d, 4);
    P.box(0, .86, -.50, .30, .20, .21, fix(5)); bar(P, [0, .78, -.42], [0, .78, -.36], .012, fix(2));             // basket
  } else if (kind === 'pram') {
    for (const s of [-1, 1]) { wheel(P, s*.25, .13, .16, .13, .035, 3); wheel(P, s*.22, .10, -.42, .10, .03, 3); bar(P, [s*.24, .13, .16], [s*.23, .62, -.18], .012, fix(2)); bar(P, [s*.22, .10, -.42], [s*.23, 1.02, .32], .012, fix(2)); } bar(P, [-.235, 1.03, .33], [.235, 1.03, .33], .017, fix(1));
    P.grid([[-.50, .50, .10, .04], [-.44, .50, .19, .10], [-.20, .52, .205, .13], [.06, .58, .20, .14], [.14, .64, .16, .08]].map(([z, y, a, b]) => ringZ(12, y, z, a, b)), fix(0), true, true);
    P.grid(Array.from({ length: 6 }, (_, i) => { const a = -.15 + i * .36; return Array.from({ length: 9 }, (_, k) => { const t = -1.45 + k / 8 * 2.9; return [Math.sin(t) * .215, .64 + Math.cos(a) * .30 * Math.max(.05, Math.cos(t) * .9 + .1), .10 - Math.sin(a + .4) * .28 * (.55 + .45 * Math.cos(t)) + .10]; }); }), fix(0), true, false);
    P.grid([[-.02, .67, .03], [-.03, .73, .065], [-.02, .79, .055]].map(([z, y, r]) => Array.from({ length: 8 }, (_, k) => [Math.sin(k/8*TAU)*r, y, z + Math.cos(k/8*TAU)*r])), fix(6), true, true); P.box(0, .30, -.10, .32, .14, .30, fix(1));
  } else {
    const q = (y, z) => { const a = .62, c = Math.cos(a), s = Math.sin(a); return [y * c - z * s + .05, y * s + z * c + .40]; }, B = (x, y0, y1, z0, z1, w, m) => P.grid([[y0, .9], [y0 + .03, 1], [y1 - .03, 1], [y1, .9]].map(([y, k]) => [[-1, z0], [1, z0], [1, z1], [-1, z1]].map(([s, z]) => { const [Y, Z] = q(y, z * k); return [x + s * w * k, Y, -Z + .8]; })), m, true, true);
    // tilted case: wheels at the back end, handle up to the hand
    const T = (x, u, v) => [x, .05 + u * .80 - v * .60, .92 - u * .60 - v * .80]; P.grid([[.03, .9], [.07, 1], [.56, 1], [.60, .9]].map(([u, k]) => [[-1, -.11], [-1, .11], [1, .11], [1, -.11]].map(([s, v]) => T(s * .19 * k, u, v * k + .02))), fix(0), true, true);
    for (const s of [-1, 1]) { bar(P, T(s*.08, .6, .06), T(s*.08, 1.02, .06), .008, fix(2), 4); bar(P, T(s*.15, .02, -.09), T(s*.19, .02, -.09), .035, fix(1), 8); } bar(P, T(-.09, 1.02, .06), T(.09, 1.02, .06), .014, fix(1));
    for (const v of [.2, .32, .44]) P.box(0, T(0, v, -.10)[1], T(0, v, -.10)[2], .36, .008, .012, fix(1));
  }
  return P.geometry();
}
const VERT = `attribute vec4 aB, iA, iC; attribute float iFloor; varying vec3 vCol; varying float vFade, vQ;
vec3 unp(float f){ vec3 c = vec3(floor(f/65536.), floor(mod(f,65536.)/256.), mod(f,256.))/255.; return c*c; }
vec3 turnX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z); }
vec3 turnY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, c*p.z-s*p.x); }
vec3 qP, qN; void prop(vec3 p, vec3 n){ int m = int(aB.z+.5); vec3 o = vec3(0.,aB.x,aB.y); float a = 0.; if (m==1) a = -iA.w*6.2832/max(aB.x*6.2832,.1); else if (m==2) a = sin(iA.w*9.)*iC.w; else if (m==3) a = -sin(iA.w*9.)*iC.w; else if (m==5) a = sin(iA.w*2.)*.10-.05;
 if (m==4) { p = turnY(p-o, sin(iA.w*5.+iC.x)*.5)+o; } else if (m>0) { p = turnX(p-o,a)+o; n = turnX(n,a); }
 qP = turnY(p*iC.y, iA.z)+vec3(iA.x,iFloor,iA.y); qN = turnY(n,iA.z); int c = int(aB.w+.5); vec3 b = unp(iC.x); vCol = c==0?b:c==1?vec3(.012):c==2?vec3(.33):c==3?b*.7:c==4?vec3(.45,.04,.03):c==5?vec3(.30,.19,.09):vec3(.62,.42,.32); vQ = float(c); vFade = iC.z; }`;
export class Props {
  constructor(ctx, group) {
    this.ctx = ctx; this.n = {}; this.mesh = {}; this.calls = 0; this.grip = new Float32Array(4);
    const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <beginnormal_vertex>', 'prop(position, normal); vec3 objectNormal = qN;').replace('#include <begin_vertex>', 'vec3 transformed = qP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol; varying float vFade, vQ;').replace('#include <color_fragment>', 'if (vFade < .995 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) >= vFade) discard; diffuseColor.rgb = vCol;'); };
    m.customProgramCacheKey = () => 'peopleProps';
    const inst = (g, mat, names, order) => { const a = names.map(k => { const q = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4); q.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, q); return q; }); const floor = new THREE.InstancedBufferAttribute(new Float32Array(N), 1); floor.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iFloor', floor); g.instanceCount = 0; const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.visible = false; o.receiveShadow = mat === m; o.renderOrder = order; o.userData.a = a; o.userData.floor = floor; o.userData.n = 0; group.add(o); return o; };
    for (const k of KINDS) this.mesh[k] = inst(build(k), m, ['iA', 'iC'], 0);
    this.dogs = new DogView(ctx, group); this.leashes = new Leashes(ctx, group); this.escaped = []; this.walked = [];
    // blasts, falling masonry and whatever is run into throw a dog like anything else
    ctx.bus?.on('impact', e => { const s = Math.hypot(e.vx || 0, e.vz || 0); if (s < 2.2) return; const reach = (e.r || 1.5) * .7 + .35;
      for (const { g, p } of this.near()) if (Math.hypot(g.x - e.x, g.z - e.z) < reach) this.strike(g, p, (e.vx || 0) * .8, (e.vz || 0) * .8, Math.min(4, s * .4)); });
    const b = new THREE.InstancedBufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, .5], 3)); b.setIndex([0, 2, 1, 0, 3, 2]);
    this.blob = inst(b, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: '#include <common>\nattribute vec4 iA, iC; attribute float iFloor; varying vec2 q; varying float f;\nvoid main(){\n#include <begin_vertex>\nq=position.xz*2.; f=iC.z; vec2 p=position.xz*iC.xy; float c=cos(iA.z), s=sin(iA.z); transformed=vec3(iA.x+c*p.x+s*p.y,.004+iFloor,iA.y+c*p.y-s*p.x);\n#include <project_vertex>\n}', fragmentShader: 'varying vec2 q; varying float f; void main(){ float d=max(0.,1.-length(q)); gl_FragColor=vec4(0.,0.,.01,f*.5*d*(2.-d)); }' }), ['iA', 'iC'], 0);
    this.list = [...KINDS.map(k => this.mesh[k]), this.blob];
  }
  begin(ox, oz) { this.ox = ox; this.oz = oz; this.walked.length = 0; this.dogs.begin(); this.leashes.begin(); for (const o of this.list) o.userData.n = 0; }
  push(o, a, b, c, d, e, f, g, h, floor = 0) { const n = o.userData.n; if (n >= N) return; o.userData.n++; const [A, B] = o.userData.a, i = n * 4; A.array[i] = a; A.array[i+1] = b; A.array[i+2] = c; A.array[i+3] = d; B.array[i] = e; B.array[i+1] = f; B.array[i+2] = g; B.array[i+3] = h; o.userData.floor.array[n] = floor; }
  dogOf(p) {
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw), r = p.seed;
    return p.dog || (p.dog = { x: p.x + c*.55 - s*.6, z: p.z - s*.55 - c*.6, yaw: p.yaw, w: r*9, v: 0, breed: breedOf(p), rest: 0, bark: 0, barkWait: 8+r*22 });
  }
  // ---- dogs are as solid as the rest: fists, feet, vehicles and blasts knock them flying; they land, lie, get up and run.
  // Hit three times they stay down. Whoever held one lets go of the lead.
  near() { return [...this.walked, ...this.escaped.map(e => ({ g: e.dog, p: null, e }))]; }
  letGo(p) {
    const g = this.dogOf(p); g.free = true; g.rest = 0; g.bark = 0;
    const e = { dog: g, seed: p.seed, fade: p.fade, age: 0, turn: 0, heading: Math.atan2(p.x - g.x, p.z - g.z) };
    this.escaped.push(e); p.dog = null; p.prop = null; return e;
  }
  strike(g, p, vx, vz, up) {
    if (g.air > 0) return false;      // already flying
    const e = p ? (p.dog === g ? this.letGo(p) : null) : this.escaped.find(q => q.dog === g); if (!e) return false;
    g.kx = vx; g.kz = vz; g.vy = Math.max(1.6, up); g.air = .02; g.hits = (g.hits || 0) + 1; g.lie = 1.5 + Math.random() * 2; g.side ||= Math.random() < .5 ? -1 : 1;
    e.age = 0; e.fade = Math.max(e.fade, .6); e.heading = Math.atan2(-vx, -vz);
    this.ctx.audio?.play?.('hitBody', 1, g); return true;
  }
  // a blow of the player's: the nearest dog just ahead
  strikeAhead(x, z, yaw, reach, force, up) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let best = null, bd = reach;
    for (const q of this.near()) { const dx = q.g.x - x, dz = q.g.z - z, d = Math.hypot(dx, dz); if (d < bd && (dx * fx + dz * fz) / (d || 1) > .6) { best = q; bd = d; } }
    return !!best && this.strike(best.g, best.p, fx * force, fz * force, up);
  }
  // vehicles that run into them
  dogHits() {
    if (!this.ctx.movers) return;
    for (const { g, p } of this.near()) {
      if (g.air > 0) continue;
      for (const m of this.ctx.movers.near(g.x, g.z, 7, this.found ||= [])) {
        const s = Math.hypot(m.vx || 0, m.vz || 0); if (m.kind === 'ped' || m.hidden || s < 1.5) continue;
        const dx = g.x - m.x, dz = g.z - m.z, sn = Math.sin(m.yaw), cs = Math.cos(m.yaw);
        if (Math.abs(-dx * sn - dz * cs) > m.hl + .25 || Math.abs(dx * cs - dz * sn) > m.hw + .25) continue;
        this.strike(g, p, m.vx * .9, m.vz * .9, Math.min(4.5, s * .35)); break;
      }
    }
  }
  // thrown, or lying where it landed. False once it is on its feet again
  tumble(g, dt) {
    if (!(g.air > 0) && !(g.lie > 0)) return false;
    const geo = this.ctx.geo;
    if (g.kx || g.kz) { const x = g.x + g.kx * dt, z = g.z + g.kz * dt; if (!geo.free || geo.free(x, z, .13, true)) { g.x = x; g.z = z; } else { g.kx *= -.35; g.kz *= -.35; } }
    if (g.air > 0) { g.air += g.vy * dt; g.vy -= 9.81 * dt; if (g.air <= 0) { if (g.vy < -2.5) { g.vy *= -.3; g.air = .001; } else { g.air = 0; g.vy = 0; } } }
    else { const k = Math.exp(-6 * dt); g.kx *= k; g.kz *= k; if ((g.hits || 0) < 3) g.lie -= dt; }
    const flat = g.lie > .35 || g.air > 0 ? g.side * Math.PI / 2 : 0; g.roll = (g.roll || 0) + (flat - (g.roll || 0)) * Math.min(1, dt * 9);
    g.v = 0; if (!(g.air > 0) && !(g.lie > 0)) g.roll = 0;
    return true;
  }
  release(p, dt) {
    if (p.prop !== 'dog') return;
    const g = this.dogOf(p), rag = p.rag?.x;
    const low = p.state === 'fall' && (p.still || p.up || (rag ? Math.max(rag[1], rag[4], rag[7], rag[10]) < .55*p.scale : p.pose[K.drop] > .45 && p.y < .15));
    g.down = low ? (g.down || 0) + dt : 0;
    if (!p.dead && g.down < .4) return;
    this.letGo(p);
  }
  flee(dt) {
    const geo = this.ctx.geo, cam = this.ctx.camera.position;
    for (let i = this.escaped.length-1; i >= 0; i--) {
      const p = this.escaped[i], g = p.dog, breed = BREEDS[g.breed], size = breed[1]/.42;
      p.age += dt; p.turn -= dt;
      const d = Math.hypot(g.x-cam.x,g.z-cam.z);
      if (p.age > 16 || d > 65) p.fade = Math.max(0,p.fade-dt*1.1);
      if (!p.fade || d > 95) { this.escaped.splice(i,1); continue; }
      if (p.turn <= 0) { p.heading += Math.sin(p.age*2+p.seed*19)*.28; p.turn = .7; }
      const hit = this.tumble(g, Math.min(dt,.064));
      const speed = 3.6+breed[1]*2, m = Math.min(dt,.064)*speed;
      let moved = false;
      for (let j=0;!hit && j<7;j++) {
        const a=p.heading+(j%2?1:-1)*Math.ceil(j/2)*.55, x=g.x-Math.sin(a)*m,z=g.z-Math.cos(a)*m;
        if (geo.free && !geo.free(x,z,.13,true)) continue;
        g.x=x;g.z=z;p.heading=a;moved=true;break;
      }
      if (!moved && !hit) { p.heading+=Math.PI*.6; p.turn=0; }
      const a=p.heading-g.yaw;g.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*9);
      g.v+=( (moved?speed:0)-g.v)*Math.min(1,dt*8);g.w+=g.v*dt/size;
      const floor=geo.floor?.(g.x,g.z)||0, length=1.08+(.63-breed[1])*.65;
      const off=(g.air||0)+Math.abs(Math.sin(g.roll||0))*breed[1]*.3;
      g.bx=g.x-Math.sin(g.yaw)*breed[3];g.by=floor+off+breed[2]*Math.cos(g.roll||0);g.bz=g.z-Math.cos(g.yaw)*breed[3];
      const rigged=this.dogs.put(p,d,dt,this.ox,this.oz,floor+off,0,0,0,length);
      if(!rigged)g.rigFade=0;
      if(g.rigFade<1)this.push(this.mesh.dog,g.x-this.ox,g.z-this.oz,g.yaw,g.w,COAT[Math.floor(p.seed*7919%1*COAT.length)],size,p.fade*(1-g.rigFade),Math.min(.6,g.v*.5),floor+off);
      this.push(this.blob,g.x-this.ox,g.z-this.oz,g.yaw,0,breed[1]*.9,breed[4],p.fade,0,floor);
      if(d<45)this.leashes.put(g,g.x+Math.sin(g.yaw)*length,floor+.01,g.z+Math.cos(g.yaw)*length,g.bx,g.by,g.bz,length,dt,this.ox,this.oz,p.fade);
    }
  }
  gripAt(p, side, x, y, z, distance) {
    if (p.state === 'fall' || p.state === 'dodge' || p.react || p.up || p.posed) return;
    const q = p.pose, scale = p.scale, phase = p.phase, amp = p.walkA || 0, cycle = p.C || .6, run = p.run || 0;
    const energy = Math.min(cycle/1.2,1.3)*amp, w = phase*Math.PI*2;
    const bob = gaitBob(phase,cycle,run,amp) + Math.min(0,p.footL || 0,p.footR || 0)*.45*amp;
    const pitch = q[K.pitch]+(.03+.13*run+.012*Math.cos(2*w))*energy;
    const roll = q[K.roll]+Math.sin(w-.1)*.022*energy, twist = q[K.twist]+.12*Math.cos(w)*energy;
    const sway = q[K.shift]-Math.sin(w-.1)*.018*energy*(1-run);
    // Inverse of the shader's pelvis and torso transforms.
    x = x/scale-sway; y = (y-(p.fl||0)-(p.y||0))/scale+q[K.drop]-bob-1.04; z /= scale;
    let c = Math.cos(roll), n = Math.sin(roll), a = x*c+y*n, b = -x*n+y*c; x=a; y=b;
    c=Math.cos(pitch); n=Math.sin(pitch); a=y*c-z*n; b=y*n+z*c; y=a; z=b;
    c=Math.cos(twist); n=Math.sin(twist); a=x*c-z*n; b=x*n+z*c; x=a; z=b;
    const o = OUTFITS[p.outfit], J = o.J || JOINTS[o.sex], build = p.row[ROW.build];
    solveGrip(x-side*J.sh*build,y+1.04-1.415,z,side,1,this.grip);
    const k = side < 0 ? K.aLp : K.aRp, weight=1-smooth(12,25,distance);
    for (let j=0;j<4;j++) q[k+j] += (this.grip[j]-q[k+j])*weight;
    q[side<0?K.swL:K.swR] *= 1-weight;
    const hand = side < 0 ? K.hLt : K.hRt;
    q[hand] += (side * 1.35 - q[hand]) * weight;
  }
  floorAt(p, x, z) {
    const geo=this.ctx.geo, wx=x+this.ox, wz=z+this.oz;
    return (geo.floorFor ? geo.floorFor(p,wx,wz) : geo.floor?.(wx,wz)) || 0;
  }
  put(p, d, dt, visible = true) {
    if (d > 90) return; const s = Math.sin(p.yaw), c = Math.cos(p.yaw), k = p.prop, r = p.seed, col = l => l[Math.floor(r * 7919 % 1 * l.length)], fade = p.fade; p.way = ((p.way || 0) + p.sp * dt) % 1000;
    const at = (x, z) => { T[0] = p.x + c*x + s*z - this.ox; T[1] = p.z + c*z - s*x - this.oz; };      // offset in the person's own directions: right, back
    if (k === 'dog') {
      const g = this.dogOf(p), breed = BREEDS[g.breed], size = breed[1]/.42;
      const geo = this.ctx.geo;
      let hand = p.rag?.x || (p.still && p.state === 'fall' ? p.body : null);
      if (!hand && this.ctx.people?.joints) {
        hand = this.handPoints ||= new Float32Array(39);
        this.ctx.people.joints(p, hand);
      }
      const q = p.pose, ap=q[K.aRp], ao=q[K.aRo], el=q[K.aRe], tw=q[K.aRt];
      const ex=-Math.sin(el)*Math.sin(tw), ey=-Math.cos(el), ez=-Math.sin(el)*Math.cos(tw);
      const hx=.19+.295*Math.sin(ao)+.287*(ex*Math.cos(ao)-ey*Math.sin(ao));
      const hy=1.41-.295*Math.cos(ao)*Math.cos(ap)+.287*((ex*Math.sin(ao)+ey*Math.cos(ao))*Math.cos(ap)-ez*Math.sin(ap));
      const hz=-.295*Math.cos(ao)*Math.sin(ap)+.287*((ex*Math.sin(ao)+ey*Math.cos(ao))*Math.sin(ap)+ez*Math.cos(ap));
      at(hx*p.scale, hz*p.scale);
      const ax = hand ? hand[24] : T[0]+this.ox, az = hand ? hand[26] : T[1]+this.oz;
      const ay = (hand ? hand[25] : Math.max(.07, (p.y || 0) + (hy - q[K.drop])*p.scale)) + (p.fl || 0);
      const length = 1.08 + (.63-breed[1])*.65;
      const stopped = p.sp < .12 && !p.rag && p.state !== 'fall';
      g.rest = stopped ? g.rest + dt : 0;
      const tx = p.x + c*.55 - s*(.48 + .28*Math.sin(p.way*.6 + r*9)), tz = p.z - s*.55 - c*(.48 + .28*Math.sin(p.way*.6 + r*9));
      const dx = tx-g.x, dz = tz-g.z, D = Math.hypot(dx,dz);
      if (D > 6) { g.x = tx; g.z = tz; g.v = 0; }
      else if (D > .12 && g.rest < 3) { const v = Math.min(D*2.4,5), m = Math.min(D,v*dt); const x=g.x+dx/D*m,z=g.z+dz/D*m; if (!geo.free || geo.free(x,z,.12)) { g.x=x;g.z=z;g.v += (v-g.v)*Math.min(1,dt*8); } else g.v *= Math.max(0,1-dt*6); const a = Math.atan2(-dx,-dz)-g.yaw; if(v>.25)g.yaw+=Math.atan2(Math.sin(a),Math.cos(a))*Math.min(1,dt*6); }
      else g.v *= Math.max(0,1-dt*6);
      // Limit horizontal range using the vertical difference between hand and collar.
      const nx = -Math.sin(g.yaw)*breed[3], nz = -Math.cos(g.yaw)*breed[3];
      const gy = (geo.floor?.(g.x,g.z)||0)+breed[2], dy = ay-gy+(geo.height?.(ax,az)||0)-(geo.height?.(g.x,g.z)||0);
      const range = Math.sqrt(Math.max(.04,length*length-dy*dy)), lx=g.x+nx-ax,lz=g.z+nz-az, dist=Math.hypot(lx,lz);
      if(dist>range){const pull=(dist-range)/dist;g.x-=lx*pull;g.z-=lz*pull;g.v*=.75;}
      g.w += (g.v*.8/size+.12)*dt;
      g.barkWait-=dt;g.bark=Math.max(0,g.bark-dt);if(g.barkWait<0 && g.v<.4){g.bark=1.5;g.barkWait=15+r*30;}
      this.walked.push({ g, p });
      if (!visible) return;
      g.bx=g.x+nx;g.by=(geo.floor?.(g.x,g.z)||0)+breed[2];g.bz=g.z+nz;
      const floor = geo.floor?.(g.x,g.z)||0;
      const rigged = this.dogs.put(p,d,dt,this.ox,this.oz,floor,ax,ay,az,length);
      if (!rigged) g.rigFade = 0;
      if (g.rigFade < 1) this.push(this.mesh.dog,g.x-this.ox,g.z-this.oz,g.yaw,g.w,col(COAT),size,fade*(1-g.rigFade),Math.min(.6,g.v*.5),floor);
      this.push(this.blob,g.x-this.ox,g.z-this.oz,g.yaw,0,breed[1]*.9,breed[4],fade,0,floor);
      if(d<45)this.leashes.put(g,ax,ay,az,g.bx,g.by,g.bz,length,dt,this.ox,this.oz,fade);
    } else if (k === 'bike') {
      at(-.46, -.12); const floor = this.floorAt(p,T[0],T[1]);
      this.gripAt(p,-1,-.46-.265,floor+1,-.12-.17,d);
      this.gripAt(p,1,-.46+.265,floor+1,-.12-.17,d);
      this.push(this.mesh.bike,T[0],T[1],p.yaw,p.way,col(PAINT),1,fade,0,floor); this.push(this.blob,T[0],T[1],p.yaw,0,.5,2.1,fade,0,floor);
    } else if (k === 'pram') {
      const z=-.46*p.scale-.33; at(0,z); const floor=this.floorAt(p,T[0],T[1]);
      for(const side of [-1,1])this.gripAt(p,side,side*.235,floor+1.03,z+.33,d);
      this.push(this.mesh.pram,T[0],T[1],p.yaw,p.way,col(PAINT),1,fade,0,floor); this.push(this.blob,T[0],T[1],p.yaw,0,.9,1.2,fade,0,floor);
    } else {
      at(.24,.06); const floor=this.floorAt(p,T[0],T[1]);
      this.gripAt(p,1,.24,floor+.95*(.05+1.02*.8-.06*.6),.06+.95*(.92-1.02*.6-.06*.8),d);
      this.push(this.mesh.trolley,T[0],T[1],p.yaw,p.way,col(CASE),.95,fade,0,floor); at(.24,.7); this.push(this.blob,T[0],T[1],p.yaw,0,.7,.9,fade,0,floor);
    }
  }
  end() { this.dogs.end(); this.leashes.end(); this.calls = this.dogs.calls + this.leashes.calls; for (const o of this.list) { const n = o.userData.n; o.visible = n > 0; o.geometry.instanceCount = n; if (n) { this.calls++; const floor = o.userData.floor; floor.clearUpdateRanges(); floor.addUpdateRange(0,n); floor.needsUpdate = true; for (const a of o.userData.a) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } } } }
}
const T = [0, 0];
