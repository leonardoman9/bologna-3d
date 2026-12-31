// Draws everyone: three levels of detail per outfit, all reading the same data texture, plus sun shadows and soft contact shadows.
import * as THREE from 'three';
import { OUTFITS, JOINTS, buildBody } from './people-body.js';
import { peopleMaterials, ROW, W } from './people-shader.js';
import { outfitViews } from './people-avatars.js';
// Mark only the live instances for upload without allocating a new update range every frame (Three.js clears the list after upload).
function setRange(a, count) { const r = a._range || (a._range = { start: 0, count: 0 }); r.start = 0; r.count = count; a.updateRanges.length = 0; a.updateRanges.push(r); a.needsUpdate = true; }
// the same vertices with an instance list of one's own
export function shared(s) { const g = new THREE.InstancedBufferGeometry(); for (const k in s.attributes) if (k !== 'iId') g.setAttribute(k, s.attributes[k]); g.setIndex(s.index); return g; }
export class PeopleView {
  constructor(ctx, max) {
    this.ctx = ctx; this.max = max; this.m = peopleMaterials(ctx.uniforms, max); this.data = this.m.data; this.stride = W * 4; this.group = new THREE.Group(); ctx.scene.add(this.group);
    const near = JOINTS.map(j => this.m.body(j, true)), far = JOINTS.map(j => this.m.body(j, false)), sh = JOINTS.map(j => this.m.shadow(j));
    // an avatar brings its own shape and texture; the shadow of the plain body of the same sex serves them all
    this.shape = OUTFITS.map((o, i) => o.av ? OUTFITS.findIndex(q => q.sex === o.sex) : i);
    const own = OUTFITS.map(o => o.av && this.m.avatar(o));
    this.lod = [0, 1, 2].map(l => OUTFITS.map((o, i) => this.mesh(o.av ? shared(o.geo[l]) : buildBody(o, l), o.av ? own[i] : (l < 2 ? near : far)[o.sex], max, 0, true)));
    this.shadows = OUTFITS.map((o, i) => o.av ? null : this.mesh(shared(this.lod[2][i].geometry), sh[o.sex], max, 1));
    const q = new THREE.InstancedBufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute([-.5, 0, -.5, .5, 0, -.5, .5, 0, .5, -.5, 0, .5], 3)); q.setIndex([0, 2, 1, 0, 3, 2]); this.blob = this.mesh(q, this.m.blob, max, 0);
    this.all = [...this.lod.flat(), ...this.shadows.filter(Boolean), this.blob]; this.tris = 0; this.size = new THREE.Vector2(); this.order = 0; this.layer = 0;
    outfitViews.add(this);
  }
  // an avatar fetched after this view was built (lib/people-avatars.js, the story's characters)
  addOutfit(i) {
    const o = OUTFITS[i], mat = this.m.avatar(o); this.shape[i] = OUTFITS.findIndex(q => q.sex === o.sex); this.shadows[i] = null;
    for (let l = 0; l < 3; l++) { const m = this.mesh(shared(o.geo[l]), mat, this.max, this.order, true); m.layers.set(this.layer); this.lod[l][i] = m; this.all.push(m); }
  }
  // the same people on another layer of the camera (those below the station): own meshes, same shapes and data
  twin(layer, order) {
    const v = Object.create(PeopleView.prototype); Object.assign(v, this); v.group = new THREE.Group(); this.ctx.scene.add(v.group);
    const copy = o => o && v.mesh(shared(o.geometry), o.material, this.max, order, o.receiveShadow);
    v.lod = this.lod.map(l => l.map(copy)); v.shadows = this.shadows.map(copy); v.blob = copy(this.blob); v.all = [...v.lod.flat(), ...v.shadows.filter(Boolean), v.blob];
    v.group.traverse(o => o.layers.set(layer)); v.order = order; v.layer = layer; outfitViews.add(v); return v;
  }
  mesh(g, m, max, order, shade = false) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max), 1); a._range = { start: 0, count: 0 }; a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iId', a); g.instanceCount = 0; const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.renderOrder = order; o.receiveShadow = shade || order === 1; o.castShadow = false; this.group.add(o); o.userData.n = 0; o.userData.a = a; return o; }
  begin(ox, oz) { this.group.position.set(ox, 0, oz); for (const o of this.all) o.userData.n = 0; }
  put(o, id) { o.userData.a.array[o.userData.n++] = id; }
  draw(id, outfit, level, shadow) { this.put(this.lod[level][outfit], id); if (shadow) this.put(this.shadows[this.shape[outfit]], id); this.put(this.blob, id); }
  end(rows) {
    const { ctx, m } = this; this.tris = 0; this.calls = 0;
    for (const o of this.all) { const n = o.userData.n; o.visible = n > 0; o.geometry.instanceCount = n; if (n) { const a = o.userData.a; setRange(a, n); this.tris += n * o.geometry.index.count / 3; this.calls++; } }
    if (rows) { m.tex.needsUpdate = true; }
    ctx.renderer.getDrawingBufferSize(m.uRes.value); if (ctx.fine && ctx.upscale < 1) m.uRes.value.multiplyScalar(ctx.upscale).round(); const L = ctx.lightDir, night = ctx.uniforms.uNight.value;
    if (L) { m.uSun.value.copy(L); m.uSun.value.y = Math.max(.24, L.y); m.uDark.value = (.60 - .28 * night) * Math.min(1, Math.max(.0, (L.y - .03) * 7)) * (1 - .75 * Math.min(1, night * 2) * (ctx.lampLight || 0)); }      // under the street lamps the moon's shadow all but goes (lib/lamp-shadows.js throws theirs)
    m.blob.uniforms.uK.value = .42 + .12 * night;
  }
}
export { ROW };
