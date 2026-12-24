// Every place you can walk into or visit. The map (M) and the minimap always show all of them, with a gold star.
// A new enterable place must be listed here, or call registerVisitable(ctx, { name, x, z, yaw, sub }) from its layer.
export function registerVisitable(ctx, place) { (ctx.visitable ||= []).push(place); ctx.poi?.refresh?.(); }

// fixed places, or ones whose layer publishes its own door; `named` borrows entries of the other map lists so that
// a place moved there (station levels, memorials) moves here too
export function visitable(ctx, named) {
  const out = [];
  const add = (name, x, z, yaw, sub) => out.push({ name, x, z, yaw, sub });
  if (ctx.sanpetronio) { const [x, z] = ctx.sanpetronio.at(31.93, -2.5); add('Basilica di San Petronio', x, z, undefined, 'Piazza Maggiore'); }
  if (ctx.salaborsa) out.push(ctx.salaborsa.poi);
  if (ctx.scuderia) add('La Scuderia', ctx.scuderia.door[0], ctx.scuderia.door[1], undefined, 'Piazza Verdi 2');
  add('Cinema Modernissimo', 60.2, -58, undefined, 'Piazza Re Enzo');
  add('Palazzo Re Enzo', -13, -61.2, -Math.PI / 2, 'scale e loggia');
  add('Autostazione', 228.4, -1158.8, -1.88, 'atrio e biglietterie');
  add('Bologna Centrale', 23.9, -1323.9, -.18, 'atrio');
  out.push(...named);
  for (const s of ctx.tobacco?.shops || []) add(s.name, s.x, s.z);
  return out.concat(ctx.visitable || []);
}
