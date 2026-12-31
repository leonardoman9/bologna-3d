// The outline of the lamp shadows (CORE of lib/lamp-shadows.js, scalar GLSL) turned into JavaScript, to draw and to test
// the shadows without a graphics card. Used by tools/ombre-tavola.mjs and test/lamp-shadows.mjs.
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export function evaluator(CORE) {
const js = CORE.replace(/^float gT0, gT1;$/m, 'let gT0, gT1;').replace(/^(?:float|void) (\w+)\(([^)]*)\)\{/gm, (m, name, args) => `function ${name}(${args.replace(/float /g, '')}){`).replace(/\bfloat /g, 'let ');
const v4 = () => ({ x: 0, y: 0, z: 0, w: 0 });
const outline = new Function('abs', 'min', 'max', 'sqrt', 'sin', 'cos', 'floor', 'fract', 'clamp', 'mix', 'smoothstep', 'vP', 'vL', 'vQ', 'vT', 'vS', 'vY0', 'vY1', js + '\nreturn shadowAt;');
const G = { vP: v4(), vL: v4(), vQ: v4(), vT: v4(), vS: v4(), vY0: v4(), vY1: v4() };
const shadowAt = outline(Math.abs, Math.min, Math.max, Math.sqrt, Math.sin, Math.cos, Math.floor, x => x - Math.floor(x), clamp, mix, smoothstep, G.vP, G.vL, G.vQ, G.vT, G.vS, G.vY0, G.vY1);
const NAMES = [['iL', 'vL'], ['iQ', 'vQ'], ['iT', 'vT'], ['iS', 'vS'], ['iY0', 'vY0'], ['iY1', 'vY1']];
// strength (0..1, before the warm tint) of instance i of the mesh at ground point (x, z), 0 outside its quad
return function at(mesh, i, x, z) {
  const m = mesh.instanceMatrix.array, a = mesh.geometry.attributes, o = i * 16, e = i * 4, E = a.iE.array;
  const dx = x - m[o+12], dz = z - m[o+14], px = dx * m[o] + dz * m[o+2], pz = dx * m[o+8] + dz * m[o+10];
  if (Math.abs(px - E[e+2]) > E[e] || Math.abs(pz - E[e+3]) > E[e+1]) return 0;
  G.vP.x = px; G.vP.y = pz;
  for (let k = 0; k < NAMES.length; k++) { const n = a[NAMES[k][0]].array, g = G[NAMES[k][1]]; g.x = n[e]; g.y = n[e+1]; g.z = n[e+2]; g.w = n[e+3]; }
  return shadowAt();
};
}
