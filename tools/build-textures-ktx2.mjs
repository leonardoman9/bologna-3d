// Builds the compressed KTX2 texture arrays used by the PBR surfaces (lib/surfaces.js):
//   textures/pbr/surfaces_a.ktx2  RGBA array: colour (sRGB) + height in alpha, 11 layers
//   textures/pbr/surfaces_b.ktx2  RGBA array: normal xy, roughness, occlusion, 11 layers
//   textures/pbr/means.json       per-layer average colour (linear) and roughness for the shader
// The source is the same textures/pbr/*_{c,n,o}.webp set used by the WebP fallback. The script combines the
// maps exactly like lib/surfaces.js does on the fly (rows flipped so v grows upwards, ORM upscaled to 1024 px),
// then encodes each array with Basis Universal UASTC 4x4 + Zstandard + full mip chain.
//
// Build tools (not shipped, needed only to regenerate the files):
//   ffmpeg (decode WebP) and basisu from Basis Universal (macOS: brew install basis-universal).
// Usage: node tools/build-textures-ktx2.mjs [--keep]   (BASISU=/path/to/basisu overrides the encoder)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

// Same order as LAYERS in lib/surfaces.js.
const LAYERS = ['plaster', 'brick', 'roof', 'setts', 'pebbles', 'stone', 'asphalt', 'grass', 'gravel', 'patches', 'wood'];
const SIZE = 1024;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PBR = join(ROOT, 'textures', 'pbr');
const BASISU = process.env.BASISU || 'basisu';
const KEEP = process.argv.includes('--keep');

function need(bin, args) {
  const r = spawnSync(bin, args, { encoding: 'utf8' });
  if (r.error || r.status !== 0) throw new Error(`${bin} not found or failed; install it first (${bin === 'ffmpeg' ? 'ffmpeg' : 'brew install basis-universal'})`);
}

function crc32(buf) {
  let c, crc = 0xffffffff;
  for (let n = 0; n < buf.length; n++) {
    c = (crc ^ buf[n]) & 0xff;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crc = (crc >>> 8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(rgba, w, h) {
  const stride = w * 4 + 1, raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    raw[y * stride] = 0;      // filter: none
    rgba.copy(raw, y * stride + 1, y * w * 4, (y + 1) * w * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;      // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}
function decode(file, w) {
  const args = ['-v', 'error', '-i', file];
  if (w !== SIZE) args.push('-vf', `scale=${SIZE}:${SIZE}:flags=bilinear`);
  args.push('-f', 'rawvideo', '-pix_fmt', 'rgba', '-frames:v', '1', '-');
  const buf = execFileSync('ffmpeg', args, { maxBuffer: SIZE * SIZE * 8 });
  if (buf.length !== SIZE * SIZE * 4) throw new Error(`${file}: got ${buf.length} bytes, expected ${SIZE * SIZE * 4}`);
  return buf;
}
const srgb = v => { const c = v / 255; return c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); };

function encode(name, files, srgbSpace) {
  const args = [
    '-ktx2', '-uastc', '-uastc_level', '2', '-mipmap', '-tex_type', '2darray',
    srgbSpace ? '-srgb' : '-linear',
    '-output_file', join(PBR, name),
    ...files,
  ];
  const r = spawnSync(BASISU, args, { encoding: 'utf8', cwd: ROOT });
  if (r.status !== 0) throw new Error(`${BASISU} failed on ${name}:\n${r.stdout || ''}\n${r.stderr || ''}`);
}

need('ffmpeg', ['-version']);
need(BASISU, ['-version']);

const dir = mkdtempSync(join(tmpdir(), 'bologna-ktx2-'));
try {
  const means = [], namesA = [], namesB = [];
  for (let l = 0; l < LAYERS.length; l++) {
    const name = LAYERS[l];
    const c = decode(join(PBR, `${name}_c.webp`), 1024);
    const nrm = decode(join(PBR, `${name}_n.webp`), 1024);
    const orh = decode(join(PBR, `${name}_o.webp`), 512);
    const A = Buffer.alloc(SIZE * SIZE * 4), B = Buffer.alloc(SIZE * SIZE * 4);
    const mean = [0, 0, 0];
    let rough = 0;
    for (let y = 0; y < SIZE; y++) {
      const sy = SIZE - 1 - y;      // same as the runtime canvas flip: row 0 is the bottom of the image
      for (let x = 0; x < SIZE; x++) {
        const i = (sy * SIZE + x) * 4, o = (y * SIZE + x) * 4;
        A[o] = c[i]; A[o + 1] = c[i + 1]; A[o + 2] = c[i + 2]; A[o + 3] = orh[i + 2];      // alpha: height
        B[o] = nrm[i]; B[o + 1] = nrm[i + 1]; B[o + 2] = orh[i + 1]; B[o + 3] = orh[i];    // normal xy, roughness, occlusion
        rough += orh[i + 1];
        if (!(i & 60)) { mean[0] += srgb(c[i]); mean[1] += srgb(c[i + 1]); mean[2] += srgb(c[i + 2]); }
      }
    }
    const m = c.length / 64;
    means.push([mean[0] / m, mean[1] / m, mean[2] / m, rough / (c.length / 4) / 255]);
    const idx = String(l).padStart(2, '0');
    const fa = join(dir, `A-${idx}.png`), fb = join(dir, `B-${idx}.png`);
    writeFileSync(fa, png(A, SIZE, SIZE)); writeFileSync(fb, png(B, SIZE, SIZE));
    namesA.push(fa); namesB.push(fb);
    console.log(`combined ${name}`);
  }
  writeFileSync(join(PBR, 'means.json'), JSON.stringify({ size: SIZE, layers: LAYERS, means }, null, 1) + '\n');
  encode('surfaces_a.ktx2', namesA, true);      // colour is sRGB, height in alpha
  encode('surfaces_b.ktx2', namesB, false);     // normal / roughness / occlusion are linear
  const size = f => `${(statSync(join(PBR, f)).size / 1048576).toFixed(2)} MiB`;
  console.log(`wrote textures/pbr/surfaces_a.ktx2 (${size('surfaces_a.ktx2')}), textures/pbr/surfaces_b.ktx2 (${size('surfaces_b.ktx2')}), textures/pbr/means.json`);
} finally {
  if (KEEP) console.log(`kept temporary layers in ${dir}`);
  else rmSync(dir, { recursive: true, force: true });
}
