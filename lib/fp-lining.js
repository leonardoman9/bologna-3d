// The inside of a shell. Vehicles are modelled from outside, one-sided: seen from within, their walls would not be there
// at all. A lining is the same geometry drawn from its back faces in the colour of trim, so that one looks out through the
// glass and nowhere else.
import * as THREE from 'three';

// parts of a lib/vehicles.js geometry that are not bodywork: glass, wheels, the drawn driver, cranks, wheel, plank
const NOT_SHELL = [2, 5, 6, 9, 10, 13, 16, 17, 18, 19, 20, 21, 24];

// For a car of the fleet. door: { x: half width, z0, z1, top } of the doorway, so that a torn off door leaves it open.
export function fleetLining(geometry, door, belt) {
  const u = { uMissing: { value: 0 } };
  const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .95, side: THREE.BackSide }); m.userData.noTerrain = true;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = '#define NO_WX\n' + s.fragmentShader;      // the inside of a car is dry
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCol; varying float vPart; varying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = aCol.w; vAt = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMissing; varying float vPart; varying vec3 vAt;').replace('#include <color_fragment>', `
int part = int(vPart + .5);
if (${NOT_SHELL.map(p => `part == ${p}`).join(' || ')}) discard;
if (abs(vAt.x) > ${(door.x * .75).toFixed(3)} && vAt.z > ${door.z0.toFixed(3)} && vAt.z < ${door.z1.toFixed(3)} && vAt.y > .25 && vAt.y < ${door.top.toFixed(3)} && mod(floor(uMissing / (vAt.x < 0. ? 4. : 8.)), 2.) > .5) discard;
diffuseColor.rgb = vAt.y > ${(belt + .03).toFixed(3)} ? vec3(.16, .15, .135) : vec3(.022, .024, .028);`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * .18;');
  };
  m.customProgramCacheKey = () => `lining ${door.x} ${door.z0} ${door.z1} ${door.top} ${belt}`;
  const mesh = new THREE.Mesh(geometry, m); mesh.frustumCulled = false; mesh.userData.missing = u.uMissing;
  return mesh;
}

// For buses and trams (lib/transit-models.js): one plain colour, lit like the rest of the saloon
let saloon = null;
export function saloonLining(geometry) {
  saloon ||= new THREE.MeshLambertMaterial({ color: '#a9a69e', emissive: '#a9a69e', emissiveIntensity: .12, side: THREE.BackSide });
  const mesh = new THREE.Mesh(geometry, saloon); mesh.frustumCulled = false;
  return mesh;
}
