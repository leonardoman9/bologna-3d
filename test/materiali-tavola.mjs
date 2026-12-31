// Before (left) and after (right) of the material trial drawn here, with no browser: a plain Lambert with a sun and a sky
// light over the baked colours. A rough idea only, not the game. node test/materiali-tavola.mjs [out.png]
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
const THREE = await import('three');
const { bake, readGlb, SAMPLES } = await import('../tools/bake-materials.mjs');
const { NEUTRAL } = await import('../lib/material-sample.js');
const { GEO } = await import('../lib/props-geo.js');

const W = 640, H = 420, ROWS = 4, image = new Uint8Array(W * 2 * H * ROWS * 3);
const sun = new THREE.Vector3(.5, .75, .45).normalize();
function draw(row, after, triangles, eye, at, fov) {      // triangles: [points (3 vectors), normals, colours]
  const cam = new THREE.PerspectiveCamera(fov, W / H, .02, 50); cam.position.fromArray(eye); cam.lookAt(...at); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  const depth = new Float32Array(W * H).fill(1e9), ox = after ? W : 0, oy = row * H;
  const put = (x, y, rgb) => { const o = ((oy + y) * W * 2 + ox + x) * 3; for (let k = 0; k < 3; k++) image[o + k] = Math.round(255 * Math.pow(Math.min(1, rgb[k]), 1 / 2.2)); };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, [.22, .2, .18]);
  for (const [P, N, C] of triangles) {
    const s = P.map(p => { const v = p.clone().project(cam); return [(v.x + 1) * W / 2, (1 - v.y) * H / 2, v.z]; });
    const area = (s[1][0] - s[0][0]) * (s[2][1] - s[0][1]) - (s[2][0] - s[0][0]) * (s[1][1] - s[0][1]); if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(s[0][0], s[1][0], s[2][0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(s[0][0], s[1][0], s[2][0]))), y0 = Math.max(0, Math.floor(Math.min(s[0][1], s[1][1], s[2][1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(s[0][1], s[1][1], s[2][1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const w = [0, 1, 2].map(i => { const a = s[(i + 1) % 3], b = s[(i + 2) % 3]; return ((a[0] - x - .5) * (b[1] - y - .5) - (b[0] - x - .5) * (a[1] - y - .5)) / area; });
      if (w[0] < 0 || w[1] < 0 || w[2] < 0) continue;
      const z = w[0] * s[0][2] + w[1] * s[1][2] + w[2] * s[2][2]; if (z >= depth[y * W + x]) continue; depth[y * W + x] = z;
      const n = new THREE.Vector3(); for (let i = 0; i < 3; i++) n.addScaledVector(N[i], w[i]); n.normalize();
      const light = .85 * Math.max(0, n.dot(sun)) + .45 + .25 * n.y;
      put(x, y, [0, 1, 2].map(k => (w[0] * C[0][k] + w[1] * C[1][k] + w[2] * C[2][k]) * light));
    }
  }
}
const models = [['retro-city-car', [2.6, 1.6, -3.3], [0, .65, 0], 36], ['sport-motorcycle', [-2.3, 1.15, -.9], [0, .55, 0], 40], ['magnum', [-.42, .13, .12], [0, .01, -.07], 36]];
for (const [row, [name, eye, at, fov]] of models.entries()) {
  const parts = await readGlb(new URL(SAMPLES[name], root)), baked = new Map((await bake(name, parts)).map(p => [p.node + '/' + p.prim, p]));
  for (const after of [false, true]) {
    const tris = [];
    for (const p of parts) {
      if (p.clear) continue;
      const b = baked.get(p.node + '/' + p.prim), n = new THREE.Matrix3().getNormalMatrix(p.at);
      let own = p.color.slice(0, 3);
      if (name === 'retro-city-car' && p.material === 'Paint_Mint') own = [.42, .013, .013];
      if (name === 'magnum') own = [.16, .15, .15];      // its picture is not read here
      const vertex = i => { const c = after && b ? (b.base && !(name === 'retro-city-car' && p.material === 'Paint_Mint') ? b.base : own).map((v, k) => v * b.bytes[i * 3 + k] / NEUTRAL) : own; return [new THREE.Vector3().fromBufferAttribute(p.position, i).applyMatrix4(p.at), new THREE.Vector3().fromBufferAttribute(p.normal, i).applyMatrix3(n).normalize(), c]; };
      for (let t = 0; t < p.index.length; t += 3) { const v = [0, 1, 2].map(k => vertex(p.index[t + k])); tris.push([v.map(q => q[0]), v.map(q => q[1]), v.map(q => q[2])]); }
    }
    draw(row, after, tris, eye, at, fov);
  }
}
{ const g = GEO.bench0();
  for (const after of [false, true]) {
    const tris = [], P = g.attributes.position, N = g.attributes.normal, C = g.attributes[after ? 'color' : 'color0'], I = g.index.array;
    for (let t = 0; t < I.length; t += 3) { const v = [0, 1, 2].map(k => I[t + k]); tris.push([v.map(i => new THREE.Vector3().fromBufferAttribute(P, i)), v.map(i => new THREE.Vector3().fromBufferAttribute(N, i)), v.map(i => [C.getX(i), C.getY(i), C.getZ(i)])]); }
    draw(3, after, tris, [1.3, 1.35, -1.7], [0, .45, 0], 40);
  }
}
const chunk = (type, data) => { const b = Buffer.alloc(data.length + 12); b.writeUInt32BE(data.length, 0); b.write(type, 4); data.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)) >>> 0, 8 + data.length); return b; };
const head = Buffer.alloc(13); head.writeUInt32BE(W * 2, 0); head.writeUInt32BE(H * ROWS, 4); head.set([8, 2, 0, 0, 0], 8);
const rows = Buffer.alloc((W * 6 + 1) * H * ROWS); for (let y = 0; y < H * ROWS; y++) rows.set(image.subarray(y * W * 6, (y + 1) * W * 6), y * (W * 6 + 1) + 1);
const to = process.argv[2] || 'materiali-tavola.png';
writeFileSync(to, Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))])); console.log(to);
