import * as THREE from 'three';
import { CAR, HIDDEN, ROUND } from './roadgraph.js';
import { craterable } from './crater-ground.js';
// White paint that belongs to the traffic rules: lane dashes, centre lines and stop lines. One instanced quad for all.
export class RoadPaint {
  constructor(ctx, graph) {
    this.ctx = ctx; this.graph = graph; this.cap = ctx.quality ? 3200 : 900; this.px = 1e9; this.ver = -1; this.enabled = true;
    const m = new THREE.MeshLambertMaterial({ color: '#b9b6ac', transparent: true, opacity: .8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1 }); craterable(m); this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), m, this.cap); this.mesh.renderOrder = -6; this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.count = 0; ctx.scene.add(this.mesh); this.job = null;
  }
  update() {                                 // rebuilt in slices when the viewer has moved on
    const f = this.ctx.focus; if (this.job) { const t = performance.now(); while (performance.now() - t < .5) if (this.job.next().done) { this.job = null; break; } return; }
    if (!this.enabled || (Math.hypot(f.x - this.px, f.z - this.pz) < 45 && this.ver === this.graph.version)) return; this.px = f.x; this.pz = f.z; this.ver = this.graph.version; this.job = this.fill(f.x, f.z);
  }
  *fill(x, z) {
    const R = this.ctx.quality ? 230 : 110, A = this.buf ||= new Float32Array(this.cap * 16); let n = 0; const put = (X, Z, dx, dz, w, l) => { if (n >= this.cap || (X-x)**2 + (Z-z)**2 > R*R) return; const o = n++ * 16; A.fill(0, o, o + 16); A[o] = -dz * w; A[o+2] = dx * w; A[o+5] = 1; A[o+8] = -dx * l; A[o+10] = -dz * l; A[o+12] = X; A[o+13] = .004; A[o+14] = Z; A[o+15] = 1; };
    const dash = (e, off, on, gap, w) => { const a = this.graph.trim(e.a, e), b = this.graph.trim(e.b, e); let s = a + on / 2; const p = e.p; for (let i = 2, S = 0; i < p.length; i += 2) { const dx = p[i]-p[i-2], dz = p[i+1]-p[i-1], L = Math.hypot(dx, dz) || 1; while (s < S + L && s < e.L - b - on / 2) { const u = (s - S) / L; put(p[i-2] + dx*u - dz/L*off, p[i-1] + dz*u + dx/L*off, dx/L, dz/L, w, on); s += on + gap; } S += L; } };
    let k = 0; for (const e of this.graph.near(x, z, R)) { if (++k % 12 === 0) yield; if (!(e.flags & CAR) || e.flags & HIDDEN || e.k < 5 || e.k > 10) continue; const room = e.w - e.pl - e.pr, all = Math.max(1, e.lf + e.lb), lw = Math.min(3.5, room / all), mid = (e.pl - e.pr) / 2;
      if (e.k >= 7) for (let i = 1; i < all; i++) dash(e, mid + (i - all / 2) * lw, e.lb && i === e.lb ? 3 : 2.6, e.lb && i === e.lb ? 1.6 : 4.4, .12);
      if (e.flags & ROUND) continue; for (const s of e.sig) { const q = this.graph.lane(e, s.d, 0); if (!q.sig) continue; const o = {}, m = this.graph.count(e, s.d); q.at(q.sig.at, o); const c = (m - 1) / 2 * lw; put(o.x - o.dz * c, o.z + o.dx * c, o.dx, o.dz, lw * m - .3, .42); } }
    this.mesh.instanceMatrix.array.set(A.subarray(0, n * 16)); this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true;
  }
}
