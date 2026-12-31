// node test/luce-interni.mjs — the light of the interiors, without a browser.
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve: (s, c, n) => s === 'three' ? n(new URL('vendor/three.module.js', root).href, c) : n(s, c) });
const THREE = await import('three'), Kit = await import('../lib/sanpetronio-kit.js');
let failed = 0;
const check = (name, ok, more = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${more !== '' ? ` (${more})` : ''}`); };
const { Mesher, finish, M, D0 } = Kit, lum = a => .2126 * a[0] + .7152 * a[1] + .0722 * a[2];
const built = draw => { const K = new Mesher(), g = new THREE.Group(); draw(K); const m = finish(K, { plain: new THREE.MeshBasicMaterial() }, g, { chunk: false })[0].geometry, P = m.attributes.position;
  return { g: m, at: i => [P.getX(i), P.getY(i), -P.getZ(i)], n: P.count, col: (i, n = 'color') => { const a = m.attributes[n]; return [a.getX(i), a.getY(i), a.getZ(i)]; } }; };
const near = (W, u, y, d) => { let best = 0, q = Infinity; for (let i = 0; i < W.n; i++) { const p = W.at(i), r = Math.hypot(p[0] - u, p[1] - y, p[2] - d); if (r < q) { q = r; best = i; } } return lum(W.col(best)); };

// ---- C1: corners and feet of walls keep less light, nothing burns out
{ // the wall of a chapel, from the floor to its springing, with a window above
  const W = built(K => K.rect('plain', [M + 20, 0, D0 + 9.2], [9.5, 0, 0], [0, 12, 0], '#e9e1cd', [0, 0, -1], 1.2));
  check('piede del muro con una riga di vertici a mezzo metro', [...Array(W.n).keys()].some(i => Math.abs(W.at(i)[1] - .5) < .01));
  const corner = near(W, M + 20, 0, D0 + 9.2), centre = near(W, M + 25, 6, D0 + 9.2);
  check('angolo più scuro del centro di almeno il 15%', corner < centre * .85, `${corner.toFixed(3)} / ${centre.toFixed(3)}`);
  let max = 0; for (const u of [M, M + 9.6, M + 29]) { const V = built(K => K.rect('plain', [u, 6, D0 + 4], [0, 0, 8], [0, 28, 0], '#ffffff', [-1, 0, 0], 1)); for (let i = 0; i < V.n; i++) max = Math.max(max, ...V.col(i)); }
  check('nessun valore sopra .95', max <= .95, max.toFixed(3)); }

process.exit(failed ? 1 : 0);
