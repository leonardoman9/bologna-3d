// Placeholder for the shared indoor physics (same signature as the module the interiors work provides, which replaces
// this file when the two are merged): it only records the props and keeps their meshes out of any later merging.
export function registerProp(ctx, object3d, opt = {}) {
  object3d.userData.own = true; (ctx.indoorStub ||= []).push({ object3d, ...opt }); return null;
}
