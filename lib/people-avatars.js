// The realistic people: Microsoft Rocketbox avatars (MIT, models/CREDITS.txt), baked by tools/bake-people.py into the
// game's own rest pose and 15 bones, so that every pose the code already makes (walking, sitting, riding, ragdoll,
// getting up, being carried) drives them unchanged through lib/people-shader.js.
// Each avatar is one more entry of OUTFITS: whoever draws a person by outfit index draws it without knowing the
// difference. Loading is awaited here, once, so that no one is ever seen changing from a dummy into a person.
// An avatar that fails to load is simply not offered: the procedural bodies remain.
import * as THREE from 'three';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { OUTFITS, buildExtras } from './people-body.js';

// file, sex (0 man, 1 woman), what it wears (the names lib code asks about), ages it may stand for, student look
const LIST = [
  ['Male_Adult_01', 0, 'shorts', 'ay'], ['Male_Adult_02', 0, 'shirt', 'a'], ['Male_Adult_03', 0, 'jacket', 'ao'], ['Male_Adult_04', 0, 'jacket', 'ay'],
  ['Male_Adult_05', 0, 'jacket', 'o'], ['Male_Adult_06', 0, 'tee', 'ay'], ['Male_Adult_08', 0, 'shirt', 'a'], ['Male_Adult_09', 0, 'tee', 'ay'],
  ['Male_Adult_10', 0, 'jacket', 'ay'], ['Male_Adult_12', 0, 'jacket', 'ay'], ['Male_Adult_13', 0, 'jacket', 'a'], ['Male_Adult_14', 0, 'shirt', 'ao'],
  ['Male_Adult_18', 0, 'tee', 'ay'], ['Male_Adult_20', 0, 'tee', 'ay'],
  ['Female_Adult_01', 1, 'shirt', 'ay'], ['Female_Adult_02', 1, 'skirt', 'ao'], ['Female_Adult_03', 1, 'tee', 'ay'], ['Female_Adult_04', 1, 'jacket', 'ay'],
  ['Female_Adult_06', 1, 'coat', 'a'], ['Female_Adult_07', 1, 'jacket', 'a'], ['Female_Adult_08', 1, 'tee', 'ay'], ['Female_Adult_09', 1, 'coat', 'ao'],
  ['Female_Adult_11', 1, 'dress', 'a'], ['Female_Adult_12', 1, 'shorts', 'y'], ['Female_Adult_14', 1, 'jacket', 'a'], ['Female_Adult_17', 1, 'tee', 'ay'],
  ['Business_Female_02', 1, 'jacket', 'o'], ['Business_Female_03', 1, 'skirt', 'o'],
  ['Male_Child_01', 0, 'tee', 'k'], ['Male_Child_02', 0, 'tee', 'k'], ['Female_Child_01', 1, 'tee', 'k'], ['Female_Child_02', 1, 'tee', 'k'],
];
export const AVATARS = [];                           // indices into OUTFITS
const BASE = new URL('../models/people/', import.meta.url).href;
// phones hold half-size textures: thirty-two full atlases are some 170 MB of video memory
const SMALL = globalThis.matchMedia?.('(pointer: coarse)').matches ? { resizeWidth: 640, resizeHeight: 384, resizeQuality: 'high' } : {};

// the things people carry (lib/people-body.js), added to an avatar: no texture (uv < 0), coloured by the person's row
function withExtras(src, J, eye, level) {
  const ex = buildExtras(level, J.sh), n = src.attributes.position.count, m = ex.p.length / 3;
  const pos = new Float32Array((n + m) * 3), nor = new Float32Array((n + m) * 3), uv = new Float32Array((n + m) * 2), ab = new Float32Array((n + m) * 4);
  const P = src.attributes.position, N = src.attributes.normal, U = src.attributes.uv, B = src.attributes._ab;
  for (let i = 0; i < n; i++) {
    pos.set([P.getX(i) * 2, P.getY(i) * 2, P.getZ(i) * 2], i * 3); nor.set([N.getX(i), N.getY(i), N.getZ(i)], i * 3);
    uv.set([U.getX(i), U.getY(i)], i * 2); ab.set([B.getX(i), B.getY(i), B.getZ(i) / 255, B.getW(i)], i * 4);
  }
  // how far this body reaches in front of and behind the axis, so that rucksack and straps lie on it
  const reach = (x, y, way) => { let best = 0; for (let k = 0; k < n; k++) { const j = k * 3; if (ab[k*4] > 1 || Math.abs(pos[j+1] - y) > .045 || Math.abs(pos[j] - x) > .045) continue; best = Math.max(best, pos[j+2] * way); } return best; };
  for (let i = 0; i < m; i++) {
    let x = ex.p[i*3], y = ex.p[i*3+1], z = ex.p[i*3+2]; const part = ex.b[i*4+3] >> 4;
    if (part === 9 && eye) { y += eye[0] - 1.648; z += eye[1] - .020 + .1005; }        // spectacles go where this face has its eyes
    if (part === 3 && z > .07) z += (reach(0, 1.22, 1) || .11) - .112;                   // the sack against the back
    else if (part === 3) {                                                              // the straps on the chest, narrow
      const side = Math.sign(x), a = Math.abs(x), mid = y > 1.45 ? .10 : y > 1.40 ? .112 : y > 1.2 ? .125 : .14; x = side * (mid + (a - mid) * .65);
      if (z < -.05 && y < 1.43) { const f = reach(x, y, -1); if (f) z = -f - .004 + (z + (y > 1.34 ? .105 : y > 1.2 ? .136 : .112)) * .5; }
    }
    pos.set([x, y, z], (n + i) * 3); nor.set([ex.n[i*3], ex.n[i*3+1], ex.n[i*3+2]], (n + i) * 3); uv.set([-1, -1], (n + i) * 2); ab.set(ex.b.slice(i*4, i*4+4), (n + i) * 4);
  }
  const g = new THREE.InstancedBufferGeometry(), idx = src.index.array, out = new Uint16Array(idx.length + ex.i.length);
  out.set(idx); for (let i = 0; i < ex.i.length; i++) out[idx.length + i] = ex.i[i] + n;
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('aUv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aB', new THREE.BufferAttribute(ab, 4)); g.setIndex(new THREE.BufferAttribute(out, 1));
  return g;
}

// how far the jaw takes each vertex of the face (tools/bake-people.py --mouth), for who is talking (lib/talk.js): folded into
// the fraction of aB.w, whose whole part is the tint region. Without the file people simply keep their mouths shut.
const mouths = fetch(BASE + 'mouth.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
function jaw(g, m) {
  const d = atob(m.v), B = g.attributes.aB;
  for (let i = 0; i < d.length; i += 3) { const k = d.charCodeAt(i) | d.charCodeAt(i + 1) << 8; B.array[k * 4 + 3] += d.charCodeAt(i + 2) / 255 * .45; }
}

async function load([file, sex, wears, ages], loader) {
  const [mouth, gltf, image] = await Promise.all([mouths.then(m => m[file]), loader.loadAsync(BASE + file + '.glb'), fetch(BASE + file + '.webp').then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(b => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none', ...SMALL }))]);
  const x = gltf.asset.extras, eye = x.eye ? x.eye[0] - 1.648 : 0, J = { sh: x.sh, hip: x.hip }, meshes = [0, 1, 2].map(i => gltf.scene.getObjectByName('lod' + i));
  const tex = new THREE.Texture(image); tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.needsUpdate = true;
  const geo = meshes.map((m, l) => withExtras(m.geometry, J, x.eye, l));
  if (mouth) jaw(geo[0], mouth);      // the nearest level only: a mouth is not seen from further off
  return { n: wears, sex, av: file, ages, hair: [], J, eye, tex, lum: x.lum, chroma: x.chroma, geo, jaw: mouth ? [mouth.y, mouth.z] : null };
}

{
  const loader = new GLTFLoader(), done = await Promise.allSettled(LIST.map(a => load(a, loader)));
  done.forEach((r, i) => { if (r.status === 'fulfilled') AVATARS.push(OUTFITS.push(r.value) - 1); else console.warn('avatar', LIST[i][0], r.reason?.message || r.reason); });
}

// ---- the story's own people: never in AVATARS, so nobody in the crowd can look like them, and nothing of theirs is
// fetched until somebody is about to stand near (lib/story/ places them). A view that has already built its meshes from
// OUTFITS listens here and builds those of the newcomer.
const CHARACTERS = { marco: ['Business_Male_04', 0, 'shirt', ''], silvia: ['Female_Adult_13', 1, 'tee', ''] };
export const outfitViews = new Set();      // { addOutfit(index) }, in the order they were built
const characters = new Map();              // name -> index into OUTFITS, or -1 while it is on the way
// the outfit of a character, or -1: not here yet (asking is what fetches it)
export function characterOutfit(name) {
  let i = characters.get(name);
  if (i !== undefined) return i;
  if (!CHARACTERS[name]) return -1;
  characters.set(name, -1);
  load(CHARACTERS[name], new GLTFLoader()).then(o => { o.story = name; const at = OUTFITS.push(o) - 1; for (const v of outfitViews) v.addOutfit(at); characters.set(name, at); })
    .catch(e => console.warn('character', name, e?.message || e));
  return -1;
}
export const isCharacter = name => !!CHARACTERS[name];
// make a figure already dressed by lib/people-look.js into a character: their own body, nothing carried
export function asCharacter(p, row, ROW, at) {
  const o = OUTFITS[at];
  p.outfit = at; p.oname = o.n; p.scale = o.sex ? .955 : 1.012; p.woman = !!o.sex; p.flags = 0;
  row[ROW.flags] = 0; row[ROW.scale] = p.scale; row[ROW.build] = 1; row[ROW.head] = 1; row[ROW.belly] = .12; row[ROW.style] = 0;
}

// the player is one person everywhere: in the saddle, in a photograph, and in their own arms and legs (lib/fp-kit.js)
export const PLAYER_AVATAR = 'Male_Adult_04';
export const playerOutfit = () => AVATARS.find(i => OUTFITS[i].av === PLAYER_AVATAR) ?? -1;
// make a figure already dressed by lib/people-look.js into the player
export function asPlayer(p, row, ROW) {
  const av = playerOutfit(); if (av < 0) return;
  p.outfit = av; p.oname = OUTFITS[av].n; p.scale = 1; p.woman = false; p.flags = 0;
  row[ROW.flags] = 0; row[ROW.scale] = 1; row[ROW.build] = 1; row[ROW.head] = 1; row[ROW.belly] = .1; row[ROW.style] = 0;
}
// the avatar for somebody: age 0 child, 1 adult, 2 old; young = a student; wears = preferred clothes, if anybody has them
const pools = new Map();
export function avatarFor(sex, age, young, wears, R) {
  const key = sex + age + (young ? 'y' : '') + wears;
  let c = pools.get(key);
  if (!c) {
    const want = age === 0 ? 'k' : age === 2 ? 'o' : young ? 'y' : 'a', all = AVATARS.filter(i => OUTFITS[i].sex === sex && OUTFITS[i].ages.includes(want));
    const like = all.filter(i => OUTFITS[i].n === wears);
    pools.set(key, c = { all, like });
  }
  if (!c.all.length) return -1;
  const from = c.like.length && R() < .5 ? c.like : c.all;
  return from[Math.floor(R() * from.length)];
}
