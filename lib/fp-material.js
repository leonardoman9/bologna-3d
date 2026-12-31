// One's own body, wherever it is drawn: arms, hands, legs and trunk on foot, at the wheel, sitting, eating, smoking,
// holding a weapon or the phone. Every such material comes from here, so that skin and cloth look the same everywhere and
// take only the light of the scene (sun, sky, rooms, street lamps): nothing of their own, so nothing glows in the dark.
// Lambert plus a soft gloss that follows the light actually arriving, and a very faint rim. No texture beyond the map
// the mesh already has, no pass of its own.
import * as THREE from 'three';

export const SKIN = '#b98666', NAIL = '#cda48c', CLOTH = '#354151', CUFF = '#27313c', JEANS = '#2e3442', SHOE = '#1c1a19';
// height of the ground under the eyes (set every frame by layers/firstperson.js): these meshes stand in the world as it is
// drawn, ground included, while lamps and rooms are measured from the local ground (lib/lights.js)
export const ground = { value: 0 };

// squash: drawn over the world, a fist never sinks into a wall but still hides its own far side.
// rig: the rigged arms of the weapons (vertex colours, the map only as grain). mottle: skin without a map of its own.
function dress(m, { squash = false, rig = false, mottle = false } = {}) {
  m.userData.noTerrain = true;
  m.onBeforeCompile = function (s, r) {
    THREE.Material.prototype.onBeforeCompile.call(this, s, r);      // the terrain's hook first: without it the body is lifted twice
    s.uniforms.uFpGround = ground;
    s.vertexShader = 'uniform float uFpGround;\n' + s.vertexShader.replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n vLampY -= uFpGround;');
    if (squash) s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n gl_Position.z = -gl_Position.w + (gl_Position.z + gl_Position.w) * .02;');
    if (rig) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'diffuseColor.rgb *= clamp(dot(texture2D(map, vMapUv).rgb, vec3(.3, .59, .11)) * 5.2, .78, 1.35);');
    if (mottle) {      // skin is never one colour: faint redder and paler patches, fixed to the hand
      s.vertexShader = 'varying vec3 vFpAt;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vFpAt = position;');
      s.fragmentShader = 'varying vec3 vFpAt;\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  { vec3 q = vFpAt*vec3(310., 270., 290.); float n = sin(q.x + 1.7*sin(q.y*.61))*sin(q.y + 1.7*sin(q.z*.73))*sin(q.z + 1.7*sin(q.x*.53)); diffuseColor.rgb *= 1. + n*vec3(.09, -.02, -.035); }`);
    }
    // skin (warm) has a broad soft gloss, cloth almost none
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
  { vec3 eyeward = normalize(vViewPosition);
    float warm = smoothstep(.03, .12, diffuseColor.r - diffuseColor.b), rim = pow(1. - saturate(dot(normal, eyeward)), 2.4);
  #if NUM_DIR_LIGHTS > 0
    outgoingLight += reflectedLight.directDiffuse/(diffuseColor.rgb + .05) * pow(saturate(dot(normal, normalize(directionalLights[0].direction + eyeward))), 12.) * mix(.008, .06, warm);
  #endif
    outgoingLight += rim*vec3(.55, .47, .40)*.035*saturate(dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(2.))); }
#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `fpBody ${+squash}${+rig}${+mottle}`;
  return m;
}

const cache = new Map();
const shared = (key, make) => { let m = cache.get(key); if (!m) cache.set(key, m = make()); return m; };
// the two materials of a body built from shapes. `over`: held in front of the eyes, drawn after the world
export const skinMaterial = ({ color = SKIN, over = false } = {}) => shared(`skin ${color} ${over}`, () => dress(new THREE.MeshLambertMaterial({ color, transparent: over }), { mottle: true }));
export const nailMaterial = ({ over = false } = {}) => skinMaterial({ color: NAIL, over });
export const sleeveMaterial = (color = CLOTH, { over = false } = {}) => shared(`cloth ${color} ${over}`, () => dress(new THREE.MeshLambertMaterial({ color, transparent: over })));
// the avatar's own picture (skin and clothes in one). No cut-outs: its alpha is not one, and ate holes in the trousers
export const avatarMaterial = (map, { over = false, squash = false, side = THREE.DoubleSide } = {}) => shared(`avatar ${map.uuid} ${over} ${squash} ${side}`, () => dress(new THREE.MeshLambertMaterial({ map, side, transparent: over }), { squash }));
// the rigged arms holding a weapon (lib/fp-rig.js); `old` is the material that came with the model
export const rigMaterial = old => shared(`rig ${old.map?.uuid}`, () => dress(new THREE.MeshLambertMaterial({ vertexColors: true, map: old.map, side: THREE.DoubleSide }), { squash: true, rig: true }));
