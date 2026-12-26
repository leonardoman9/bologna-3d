// What has not moved is not worked out again. three.js composes the matrix of every object of the scene at every frame,
// walls and pavements included: 3–5 ms of CPU in the middle of the city. Here an object's matrices are redone only when
// its position, turn or size have changed, when it has been moved to another parent, or when its parent has moved.
// For a matrix written by hand (matrixAutoUpdate false) set matrixWorldNeedsUpdate, as everywhere in the game.
import * as THREE from 'three';

export const plain = THREE.Object3D.prototype.updateMatrixWorld;      // three's own, for comparisons
export function moved(force) {
  if (this.matrixAutoUpdate) {
    const p = this.position, q = this.quaternion, s = this.scale;
    const w = this.was || (this.was = [NaN, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    if (w[0] !== p.x || w[1] !== p.y || w[2] !== p.z || w[3] !== q._x || w[4] !== q._y || w[5] !== q._z || w[6] !== q._w || w[7] !== s.x || w[8] !== s.y || w[9] !== s.z || this.pivot !== null) {
      w[0] = p.x; w[1] = p.y; w[2] = p.z; w[3] = q._x; w[4] = q._y; w[5] = q._z; w[6] = q._w; w[7] = s.x; w[8] = s.y; w[9] = s.z;
      this.updateMatrix();
    }
  }
  if (this.under !== this.parent) { this.under = this.parent; this.matrixWorldNeedsUpdate = true; }
  if (this.matrixWorldNeedsUpdate || force) {
    if (this.matrixWorldAutoUpdate === true) { if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix); }
    this.matrixWorldNeedsUpdate = false; force = true;
  }
  const c = this.children;
  for (let i = 0, n = c.length; i < n; i++) c[i].updateMatrixWorld(force);
}
THREE.Object3D.prototype.updateMatrixWorld = moved;
