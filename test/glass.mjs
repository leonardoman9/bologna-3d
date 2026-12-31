// Glass: its measures, its states, how it breaks and lets through. No browser.
//   node test/glass.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { shopWindow, shopPick, BAY, SHOP } from '../lib/facade-panes.js';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8'), glsl = read('lib/facade.js');
const n = v => String(v).replace(/^0\./, '.');
assert.ok(glsl.includes(`if (r < ${n(BAY.below)}) {`) && glsl.includes(`hw = min(w*.5-${n(BAY.side)}, ${BAY.max})`), 'the portico bay');
assert.ok(glsl.includes('bool shop = r > .45') && glsl.includes(`min(${SHOP.max},vI.w*${n(SHOP.share)}) : ${n(SHOP.door)}`) && glsl.includes('q = vec2(cx, p.y-1.3)') && glsl.includes('box2(q, vec2(hw,1.3), a)'), 'the ground floor');
assert.ok(glsl.includes('mod(bay*37.+floor(sd*1000.+.5)*17.+mod(bay*bay,29.)*11., 97.)/97.'), 'the pick of a bay');
assert.equal(SHOP.hi - SHOP.lo, 2.6); assert.equal((SHOP.hi + SHOP.lo) / 2, 1.3);
assert.deepEqual(shopWindow(9, .2, 4), { hw: 1.45, lo: .5, hi: 2.93 }); assert.equal(shopWindow(9, .7, 4), null);
for (let bay = 0; bay < 40; bay++) assert.equal(!!shopWindow(1, .317, 3.4, bay), shopPick(bay, .317) > .45);
console.log('ok   painted glass: the measures of the shader');
