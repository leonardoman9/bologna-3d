// Three.js recomputes the matrices of the whole scene graph every frame, hidden objects too: the pooled detailed cars,
// the unused pigeons and the places that are switched off are thousands of nodes. With this, the walk that runs from
// `root` leaves out its hidden children. One seen hidden for the first time is still updated once, and then again every
// EVERY walks, so that what reads a hidden object's matrixWorld never finds it far behind. A call made on the child
// itself (updateMatrixWorld, updateWorldMatrix, getWorldPosition) does all the work as before.
const EVERY = 32;

export function sleepHidden(root) {
  const seen = new WeakSet(); let turn = 0;
  root.updateMatrixWorld = function (force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.matrixWorldAutoUpdate === true) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); }
      this.matrixWorldNeedsUpdate = false; force = true;
    }
    turn = (turn + 1) % EVERY;
    const c = this.children;
    for (let i = 0, n = c.length; i < n; i++) {
      const o = c[i];
      if (!o.visible) { if (i % EVERY !== turn && seen.has(o)) continue; seen.add(o); }
      o.updateMatrixWorld(force);
    }
  };
}
