// Who a person is: age, build, skin, hair, clothes and what they carry. Everything follows from one random stream.
import { ROW } from './people-shader.js';
import { OUTFITS, PART, HAIR } from './people-body.js';
import { avatarFor } from './people-avatars.js';
const SKIN = [0xf0cdb4, 0xe9c0a2, 0xe3b594, 0xdcae8c, 0xd6a27e, 0xc4957a, 0xac7c62, 0x8d6450, 0x6e4c3d, 0x523a30, 0x3f2d26], HAIRC = [0x17110e, 0x241812, 0x2e1f16, 0x3d291c, 0x523824, 0x6d4c30, 0x8a673f, 0xb08d58, 0x7a3a1e], GREY = [0x8d8a86, 0xb5b2ad, 0xd6d3cd, 0x6d6964];
const TEE = [0xe8e4da, 0xd9d4c8, 0x23262b, 0x2f3d55, 0x7d8c95, 0x8a3b32, 0x46604f, 0xc9a24b, 0x5f7f9e, 0xb8b2a4, 0x394a3a, 0xd88f72, 0x9c4a55, 0x30343c], JACKET = [0x2b2f36, 0x3a4456, 0x4d5340, 0x7a5b3c, 0x1d2025, 0x8c7a5e, 0x5a2f2c, 0x2e4a5c, 0xa89878, 0x6c6f72, 0x3f3430, 0xb5542f], SHIRT = [0xe9ebee, 0xcfdbe6, 0xaec4d8, 0x7f9bb5, 0xe6d9c6, 0x5a7390, 0x8b3f3c, 0x4c6250, 0xd9c7cf];
const DRESS = [0x9c3b3b, 0x2f4d6b, 0xd9a441, 0xc7ccd4, 0x4e6b52, 0x23252c, 0xd8896f, 0x7a4d73, 0xe5ddcd, 0x3c7a7d, 0xb5c4a0], JEANS = [0x2c3a52, 0x3d5274, 0x5f7898, 0x24282f, 0x1e2430, 0x7e93ab], CHINO = [0x8f8168, 0xb3a586, 0x4a4b44, 0x2d2f35, 0x5b5045, 0xc8bda6, 0x3b4334], SHOES = [0xe4e2dc, 0x24211f, 0x4a3222, 0x6e4a2c, 0xb9b4aa, 0x7b8794, 0x3a3f47, 0x9a3b32], BAG = [0x2a2420, 0x5a3a25, 0x7a2f2a, 0x33475a, 0x9b7a4e, 0x1c1d20, 0x4f5b3e, 0xc9b28c];
const KIDS = [0xe05a4a, 0xf2b63d, 0x4aa3c9, 0x6bb36a, 0xe88fb0, 0x5a66b5, 0xf0ede4, 0xe07a35];
const YOUNG_TOP = [...TEE, 0xe05a4a, 0xf2b63d, 0x4aa3c9, 0x6bb36a, 0xe88fb0, 0x5a66b5, 0xf0ede4, 0xe07a35];
export function dress(p, d, R, why, hour, opt = {}) {
  const o = p.id * p.stride, pick = a => a[Math.min(a.length - 1, Math.floor(R() * a.length))], set = (k, v) => { d[o + ROW[k]] = v; };
  const student = !!opt.student, casual = student || !!opt.young || why === 2;
  const kid = opt.age === 0 || opt.age === undefined && !student && R() < (why === 5 ? .20 : why === 1 && hour > 20 || why === 2 ? .01 : .075), old = !kid && !student && (opt.age === 2 || opt.age === undefined && R() < (why === 2 ? .02 : why === 5 ? .2 : hour > 21 ? .03 : .17));
  const woman = opt.woman ?? R() < .51, jog = opt.jog, warm = hour > 11 && hour < 19; p.age = kid ? 0 : old ? 2 : 1; p.woman = woman; p.student = student;
  let n = jog ? (woman ? 'tee' : 'shorts') : kid ? (woman ? (R() < .4 ? 'dress' : 'tee') : (R() < .45 ? 'shorts' : 'tee')) : casual ? (woman ? (r => r < .42 ? 'tee' : r < .68 ? 'dress' : r < .86 ? 'skirt' : 'jacket')(R()) : (r => r < (warm ? .56 : .42) ? 'tee' : r < .80 ? 'shorts' : r < .94 ? 'jacket' : 'shirt')(R())) : woman ? (r => r < (warm ? .30 : .16) ? 'tee' : r < .52 ? 'jacket' : r < (warm ? .74 : .64) ? 'dress' : r < .87 ? 'skirt' : 'coat')(R()) : (r => old ? (r < .55 ? 'shirt' : 'jacket') : r < (warm ? .34 : .18) ? 'tee' : r < .58 ? 'jacket' : r < .90 ? 'shirt' : 'shorts')(R());
  if (old && woman && n === 'tee') n = 'skirt'; p.outfit = OUTFITS.findIndex(q => q.n === n && q.sex === +woman); p.oname = n;
  const young = casual, tall = kid ? .62 + R() * .22 : (woman ? .932 : 1.003) + (R() + R() - 1) * .062 - (old ? .02 : 0); p.scale = tall;
  set('scale', tall); set('build', (kid ? .95 : .955) + (R() + R() - 1) * (young ? .05 : .085) + (old ? .045 : 0)); set('head', kid ? 1.30 - (tall - .62) * .75 : 1 + (1 - tall) * .35);
  const skin = R(), s = SKIN[Math.floor(skin < .80 ? skin / .80 * 5.4 : 5.4 + (skin - .80) / .20 * 5.59)]; const dark = skin > .86; set('skin', s);
  const grey = old ? R() < .85 : !kid && !casual && R() < .10, col = grey ? pick(GREY) : dark ? HAIRC[Math.floor(R() * 3)] : HAIRC[Math.floor(R() ** 1.35 * 9)]; set('hair', col);
  let flags = grey ? 1 << 16 : 0; const bit = k => 1 << (PART[k] - 1), hs = woman ? (kid ? [2, 4, 4, 3] : old ? [3, 3, 5, 3] : [2, 2, 2, 3, 4, 4, 5]) : old ? [6, 6, 0, 7, 0] : kid ? [0, 0, 1] : [0, 0, 0, 7, 7, 1, 6]; flags |= (jog && woman ? HAIR.tail : pick(hs)) << 12;
  if (!dark && R() < .3) flags |= 1 << 15; if (!woman && !kid && R() < (old ? .3 : .42)) flags |= bit('beard'); if (R() < (old ? .6 : kid ? .06 : .2)) { flags |= bit('glasses'); if (hour > 9 && hour < 19 && !kid && R() < (old ? .3 : .65)) flags |= 1 << 17; }
  const pat = Math.floor(R() * 8), denim = pat < 4 || kid; set('top', kid ? pick(KIDS) : jog ? pick(KIDS) : n === 'jacket' || n === 'coat' ? pick(JACKET) : n === 'shirt' ? pick(SHIRT) : n === 'dress' ? pick(DRESS) : pick(casual ? YOUNG_TOP : TEE));
  set('bottom', jog ? 0x1d2026 : n === 'skirt' ? pick(DRESS) : denim ? pick(JEANS) : pick(CHINO)); set('shoe', jog || kid ? pick(KIDS) : pick(SHOES)); set('accent', pick(R() < .5 ? TEE : KIDS)); set('bag', pick(BAG));
  p.prop = null; p.carry = 0; const r = R(); p.job = '';
  if (!jog && !kid) {
    if (young ? r < (student ? .76 : .62) : why === 4 ? r < .42 : r < .10) flags |= bit('backpack'); else if (woman && r < .72) flags |= bit('handbag');
    if (why === 0 && R() < .42 || why === 6 && R() < .12) { flags |= bit('shopping'); p.carry = 1; }
    if (why === 4 && warm && R() < .28) flags |= bit(woman && R() < .6 ? 'sunhat' : 'cap'); else if (R() < (woman ? .02 : .07)) flags |= bit('cap');
    if (old && R() < .24) { flags |= bit('stick'); p.job = 'cane'; } else if (old && !woman && R() < .45) p.job = 'behind';
    else if (!opt.plain) { const q = R(); if (why === 3 && q < .34) p.prop = 'trolley'; else if (q < (why === 2 ? .07 : .035)) p.prop = 'bike'; else if (!old && why !== 2 && hour > 8 && hour < 20 && q > .965) p.prop = 'pram'; else if ((why === 5 ? q > .70 : why === 6 ? q > .80 : q > (hour > 8 && hour < 20 ? .865 : .91)) && hour > 6) p.prop = 'dog'; }
  } else if (kid && R() < .25) flags |= bit(R() < .5 ? 'cap' : 'backpack');
  // a real face and real clothes (lib/people-avatars.js): what was drawn above stays as the colours of what they carry
  const av = avatarFor(+woman, kid ? 0 : old ? 2 : 1, casual, n, R), real = av >= 0;
  if (real) {
    p.outfit = av; p.oname = OUTFITS[av].n; flags &= ~bit('beard'); if (R() < .55 && !kid) flags |= 1 << 19;
    set('head', kid ? 1.12 : 1); set('build', (kid ? .97 : .985) + (R() + R() - 1) * (kid ? .05 : casual ? .09 : .13) + (old ? .025 : 0));
  }
  p.flags = flags; set('flags', flags); set('style', (real ? 0 : p.outfit) + 16 * pat); set('belly', (kid ? .3 : (R() ** 2) * (young ? .4 : woman ? .45 : old ? 1.1 : .8)) * (real ? .3 : 1)); set('ground', 0); set('slopeX', 0); set('slopeZ', 0);
  p.v0 = jog ? 2.7 + R() * .8 : kid ? 1.15 + R() * .3 : old ? .72 + R() * .28 : 1.12 + R() * .42 + (why === 3 ? .15 : 0);
}
