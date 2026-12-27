// Keeps Palazzo Paleotti in the map tiles (its terrain floor and the key layers/graffiti.js hangs the Piazza Verdi mural
// on) but stops the generic building from being drawn: layers/paleotti.js draws it as a model of its own.
import * as P from '../lib/paleotti-plan.js';
const P1 = P.at(...P.P1), P2 = P.at(...P.P2);
const near = (p, q) => Math.abs(p[0] - q[0]) < .2 && Math.abs(p[1] - q[1]) < .2;
export async function add(ctx) {
  const prev = ctx.sift;
  ctx.sift = (name, d) => {
    if (prev) d = prev(name, d);
    if (name.startsWith('t/')) for (const v of Object.values(d)) {
      const i = v.b?.findIndex(b => b.p?.[0]?.some((p, k, r) => { const q = r[(k + 1) % r.length]; return (near(p, P1) && near(q, P2)) || (near(q, P1) && near(p, P2)); }));
      if (i >= 0) v.b[i] = { ...v.b[i], ours: true, bare: new Set(v.b[i].p[0].map((_, k) => k)) };
    }
    return d;
  };
}
