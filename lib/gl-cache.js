// Three.js uploads an array uniform again every time it moves to another material, changed or not; the rooms' light
// (lib/rooms.js) is seven such arrays of twenty, so most of those calls repeat what the program already holds. A uniform
// keeps its value until the program is linked again (with new locations), so an identical upload can simply be dropped.
export function cacheUniforms(gl) {
  const send = gl.uniform4fv.bind(gl), held = new WeakMap();
  gl.uniform4fv = (at, v) => {
    if (!at) return;
    const old = held.get(at);
    if (old && old.length === v.length) { let i = 0; while (i < v.length && old[i] === v[i]) i++; if (i === v.length) return; old.set(v); }
    else held.set(at, new Float32Array(v));
    send(at, v);
  };
}
