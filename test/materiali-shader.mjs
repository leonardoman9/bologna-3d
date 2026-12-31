// The shaders of the material trial, built as three would build them (Lambert plus the patches) and compiled with glslc,
// when it is installed. node test/materiali-shader.mjs
import { spawnSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { registerHooks } from 'node:module';
const root = new URL('..', import.meta.url);
registerHooks({ resolve(spec, ctx, next) { if (spec === 'three') return next(new URL('vendor/three.module.js', root).href, ctx); return next(spec, ctx); } });
if (spawnSync('glslc', ['--version']).error) { console.log('--  glslc non installato: saltato'); process.exit(0); }
const THREE = await import('three');
const { finishShader, gunShader } = await import('../lib/finish-shader.js');
const { propMaterial } = await import('../lib/props-geo.js');

const expand = s => s.replace(/^[ \t]*#include +<([\w.]+)>/gm, (_, n) => expand(THREE.ShaderChunk[n]));
const defines = '#define USE_COLOR\n#define average three_average\n#define NUM_SUN_LIGHTS 0\n#define NUM_SUN_LIGHT_SHADOWS 0\n#define NUM_DIR_LIGHTS 1\n#define NUM_SPOT_LIGHTS 0\n#define NUM_POINT_LIGHTS 0\n#define NUM_HEMI_LIGHTS 1\n#define NUM_RECT_AREA_LIGHTS 0\n#define NUM_SPOT_LIGHT_MAPS 0\n#define NUM_SPOT_LIGHT_COORDS 0\n#define NUM_DIR_LIGHT_SHADOWS 0\n#define NUM_SPOT_LIGHT_SHADOWS 0\n#define NUM_POINT_LIGHT_SHADOWS 0\n#define NUM_LIGHT_PROBE_GRIDS 0\n#define NUM_CLIPPING_PLANES 0\n#define UNION_CLIPPING_PLANES 0\n';
const head = '#version 310 es\nprecision highp float; precision highp int; precision highp sampler2D;\n#define texture2D texture\n' + defines + 'uniform mat4 viewMatrix; uniform vec3 cameraPosition; uniform bool isOrthographic;\n';
const vertexHead = head + '#define attribute in\n#define varying out\nuniform mat4 modelMatrix, modelViewMatrix, projectionMatrix; uniform mat3 normalMatrix;\nin vec3 position, normal, color; in vec2 uv;\n';
const fragmentHead = head + '#define varying in\nout vec4 outColor;\n#define gl_FragColor outColor\nvec4 linearToOutputTexel(vec4 v){ return v; }\n';
const dir = mkdtempSync(join(tmpdir(), 'mat-')); let bad = 0;
function compile(name, material, instanced) {
  const shader = { vertexShader: THREE.ShaderLib.lambert.vertexShader, fragmentShader: THREE.ShaderLib.lambert.fragmentShader, uniforms: {} };
  material.onBeforeCompile(shader, null);
  for (const [stage, text, top] of [['vert', shader.vertexShader, vertexHead + (instanced ? 'in mat4 instanceMatrix;\n' : '')], ['frag', shader.fragmentShader, fragmentHead]]) {
    const file = join(dir, `${name}.${stage}`); writeFileSync(file, top + (instanced ? '#define USE_INSTANCING\n' : '') + (material.map ? '#define USE_MAP\n#define MAP_UV uv\n' : '') + expand(text));
    const r = spawnSync('glslc', ['--target-env=opengl', '-fauto-map-locations', '-fauto-bind-uniforms', '-o', join(dir, 'x.spv'), file], { encoding: 'utf8' });
    if (r.status) bad++; console.log(r.status ? 'NO  ' : 'ok  ', name, stage, r.status ? r.stderr.slice(0, 1500) : '');
  }
}
const car = { uFin: { value: new THREE.Vector4() }, uFinW: { value: new THREE.Vector4() } };
compile('bodywork', finishShader(new THREE.MeshLambertMaterial({ vertexColors: true }), car));
const tex = new THREE.Texture();
compile('gun', gunShader(new THREE.MeshLambertMaterial({ vertexColors: true })));
compile('props', propMaterial({ value: 0 }, tex), true);
process.exit(bad ? 1 : 0);
