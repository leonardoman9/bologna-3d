// «Elevata»: a second, small shadow map round the player. The city's map covers some 190 m with 9 cm to a pixel; this
// one covers 48 m with a little over 2 cm, so the shadows of sills, railings, columns and chairs keep their shape.
// It is a second directional light that gives no light: its map is read in place of the sun's wherever it reaches.
import * as THREE from 'three';

const HALF = 24, SIZE = 2048;
function patch() {
  const C = THREE.ShaderChunk, line = C.lights_fragment_begin.split('\n').find(l => l.includes('getShadow( directionalShadowMap[ i ]'));
  if (!line) { console.warn('near shadows: three.js changed'); return false; }
  C.lights_fragment_begin = C.lights_fragment_begin.replace(line, `
		#if ( UNROLLED_LOOP_INDEX == 0 ) && ( NUM_DIR_LIGHT_SHADOWS > 1 )
		directLight.color *= ( directLight.visible && receiveShadow ) ? nearSunShadow() : 1.0;
		#elif ( NUM_DIR_LIGHT_SHADOWS < 2 ) || ( UNROLLED_LOOP_INDEX != 1 )      // the second light is black: reading its shadow would be thrown away
${line}
		#endif`);
  C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 1
float nearSunShadow() {
	vec3 p = vDirectionalShadowCoord[ 1 ].xyz / vDirectionalShadowCoord[ 1 ].w;
	float out_ = p.z > 1. ? 1. : smoothstep( .41, .49, max( abs( p.x - .5 ), abs( p.y - .5 ) ) );
	float near_ = 1., far_ = 1.;
	if ( out_ < 1. ) near_ = getShadow( directionalShadowMap[ 1 ], directionalLightShadows[ 1 ].shadowMapSize, directionalLightShadows[ 1 ].shadowIntensity, directionalLightShadows[ 1 ].shadowBias, directionalLightShadows[ 1 ].shadowRadius, vDirectionalShadowCoord[ 1 ] );
	if ( out_ > 0. ) far_ = getShadow( directionalShadowMap[ 0 ], directionalLightShadows[ 0 ].shadowMapSize, directionalLightShadows[ 0 ].shadowIntensity, directionalLightShadows[ 0 ].shadowBias, directionalLightShadows[ 0 ].shadowRadius, vDirectionalShadowCoord[ 0 ] );
	return mix( near_, far_, out_ );
}
#endif`;
  return true;
}

// Call before anything is drawn. Returns update(on, ctx): true when the map has to be drawn again this frame
export function nearShadow(scene) {
  const ok = patch(), light = new THREE.DirectionalLight(0x000000, 0), s = light.shadow;
  light.castShadow = false; light.visible = false; s.mapSize.set(SIZE, SIZE); s.radius = 2; s.normalBias = .03; s.bias = -.00006; s.autoUpdate = false;
  const cam = s.camera; cam.left = cam.bottom = -HALF; cam.right = cam.top = HALF; cam.near = 2700; cam.far = 3200;
  scene.add(light, light.target);
  const f = new THREE.Vector3(), c = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), used = new THREE.Vector3(), at = new THREE.Vector3(1e9, 0, 0);
  let other = false;
  return (on, ctx) => {
    on = on && ok;
    if (light.castShadow !== on) { light.castShadow = light.visible = on; at.x = 1e9; }
    if (!on) return false;
    const walk = ctx.mode === 'walk' && !ctx.viewHigh && !ctx.fluidDrive?.active, camera = ctx.camera, L = ctx.lightDir;
    camera.getWorldDirection(f); f.y = 0; f.normalize();
    if (walk) c.copy(camera.position).addScaledVector(f, HALF * .6); else c.set(-1e6, 0, -1e6);      // from the air: the city's map is enough
    c.set(Math.round(c.x / 2) * 2, 0, Math.round(c.z / 2) * 2); c.y = walk ? ctx.geo.height?.(c.x, c.z) ?? 0 : 0;
    // cars and people move, so it is drawn again while walking: every other frame, which is still smooth and costs half
    const moved = c.distanceToSquared(at) > 1e-6 || used.distanceToSquared(L) > 1e-6 || ctx.shadowsDirty;
    if (!moved && (!walk || (other = !other))) return false;
    at.copy(c); used.copy(L);
    const texel = HALF * 2 / SIZE; X.set(0, 1, 0).cross(L).normalize(); Y.copy(L).cross(X);
    const a = c.dot(X), b = c.dot(Y); c.addScaledVector(X, Math.round(a / texel) * texel - a).addScaledVector(Y, Math.round(b / texel) * texel - b); if (Math.abs(c.y) < 1e-5) c.y = 1e-4;
    light.target.position.copy(c); light.position.copy(c).addScaledVector(L, 3000); light.target.updateMatrixWorld();
    s.needsUpdate = true; return true;
  };
}
