// The names of three.js that our reflections are written with must exist in the version in vendor/, and the paint of a car
// close by (a copy of its material) must be given its reflection again. node test/riflessi.mjs
import { readFileSync } from 'node:fs';
const three = readFileSync(new URL('../vendor/three.module.js', import.meta.url), 'utf8'), env = readFileSync(new URL('../lib/env-light.js', import.meta.url), 'utf8'), cars = readFileSync(new URL('../lib/model-cars.js', import.meta.url), 'utf8');
const hook = env.slice(env.indexOf('m.onBeforeCompile = function'), env.indexOf('m.customProgramCacheKey = ()'));
const used = [...new Set([...hook.matchAll(/\b(ENVMAP_[A-Z_]+|roughnessToMip|envMapRotation|transform\w+|inverseTransform\w+|textureCubeUV|vViewPosition)\b/g)].map(m => m[1]))], missing = used.filter(n => !three.includes(n));
let bad = 0; const check = (name, ok, note = '') => { console.log((ok ? 'ok  ' : 'NO  ') + name + (note ? ' (' + note + ')' : '')); if (!ok) bad++; };
check('i nomi usati dai riflessi esistono nella libreria', used.length > 3 && !missing.length, missing.length ? 'mancano ' + missing.join(', ') : used.length + ' nomi');
check('la vernice delle auto vicine riprende il riflesso', /p\.key === 'paint'\)[^\n]*ctx\.reflect/.test(cars));
process.exit(bad ? 1 : 0);
