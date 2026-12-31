import * as THREE from 'three';
import { field } from './lights.js';
// Wet ground, puddles and lying snow on every lit surface, from one patch of the shared shader chunks (like the lamp light).
// What is under a roof stays dry: a small top-down map of the heights of the buildings around the viewer says what the sky
// reaches. The same map keeps rain and snow out of porticoes and rooms. patchWeather() must run before the first compile.
export const SIZE = 192, PX = 384;                   // metres covered and pixels of the roof map
export const surf = {
  a: new Float32Array([0, 0, 1 / SIZE, 0]),          // roof map corner x, z, 1 / size, time in seconds
  b: new Float32Array(4),                            // wetness, puddles, snow cover, rain falling now
  hor: new Float32Array(3), zen: new Float32Array(3), sun: new Float32Array([0, 1, 0, 0]),   // sky seen in the puddles; sun direction and strength
  canvas: null, tex: null,
};
export function patchWeather() {
  if (surf.tex) return;
  const c = surf.canvas = document.createElement('canvas'); c.width = c.height = PX;
  const t = surf.tex = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.NearestFilter; t.clone = () => t;
  const C = THREE.ShaderChunk;
  C.lights_pars_begin = `uniform sampler2D wxRoof; uniform vec4 wxA, wxB, wxSun; uniform vec3 wxHor, wxZen; vec3 wxAdd = vec3(0.);
float wxH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float wxN(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wxH(i),wxH(i+vec2(1,0)),f.x),mix(wxH(i+vec2(0,1)),wxH(i+vec2(1,1)),f.x),f.y); }
` + C.lights_pars_begin;
  const body = `
if (wxB.x + wxB.z > .004) {
  vec3 wp = cameraPosition - vViewPosition*mat3(viewMatrix), wn = normal*mat3(viewMatrix);
  vec2 uv = (wp.xz - wxA.xy)*wxA.z; float roof = max(abs(uv.x-.5), abs(uv.y-.5)) < .5 ? textureLod(wxRoof, uv, 0.).r*127.5 : 0.;
  float open = step(roof - .8, vLampY)*step(1.05, length(vViewPosition)), up = smoothstep(.55, .9, wn.y);
  if (open > 0.) {
    float wet = wxB.x*(1.-.65*wxB.z);
    diffuseColor.rgb *= 1. - wet*mix(.14, lampA.w > 0. ? .62 : .4, up);      // at night wet stone is dark, and what shines on it is the mirrored light
    if (up > 0. && wet > .003) {
      vec3 dv = wp - cameraPosition; float camDist = length(dv), nearWet = 1. - smoothstep(35., 70., camDist);
      vec3 V = normalize(dv);
      if (nearWet > 0.) {
        float low = 1. - step(.6, vLampY), pud = 0.;
        // Puddles only form at street level (vLampY < .6): roofs and upper floors skip their noise entirely.
        if (low > .5) {
          float yb = wxB.y*nearWet, n = wxN(wp.xz*.33)*.65 + wxN(wp.xz*1.15 + 7.)*.35;
          pud = smoothstep(.6, .76, n + (yb-1.)*.22)*yb*low*up;
        }
        vec3 N = vec3((wxN(wp.xz*9.)-.5)*.05*nearWet, 1., (wxN(wp.xz*9.+31.)-.5)*.05*nearWet);
        float ring = 0.;
        if (wxB.w > .02 && pud > .02 && camDist < 45.) {       // rings where drops fall into puddles
          for (int i = 0; i < 2; i++) { vec2 q = wp.xz*(1.9+float(i)*.7) + float(i)*13.7, id = floor(q); float h = wxH(id), t = fract(wxA.w*(1.1+h*.5) + h*7.);
            vec2 d = fract(q) - .5 - (vec2(wxH(id+3.), wxH(id+9.))-.5)*.4; float r = length(d), w = (1.-smoothstep(.0, .06, abs(r - t*.42)))*(1.-t)*step(1.-wxB.w, h*.999+.001);
            ring += w; N.xz += d/(r+.02)*w*.35; } }
        vec3 R = reflect(V, normalize(N)); R.y = abs(R.y);
        float F = .03 + .97*pow(1. - clamp(-V.y, 0., 1.), 4.), k = mix(.22*wet, min(1., wet*1.2), pud);
        diffuseColor.rgb *= 1. - .45*pud;
        vec3 refl = mix(wxHor, wxZen, pow(clamp(R.y, 0., 1.), .5))*F + wxHor*ring*.12 + vec3(1.,.93,.8)*pow(max(dot(R, wxSun.xyz), 0.), 220.)*wxSun.w*F*3.;
        if (lampA.w > 0.) { vec2 q = wp.xz + R.xz*min(3.5/max(R.y, .08), 22.), a = (q - lampA.xy)*lampA.z; if (max(abs(a.x), abs(a.y)) < .5) { vec3 l = textureLod(lampNear, a+.5, 0.).rgb; refl += l/(1.+.45*(l.r+l.g+l.b))*lampA.w*(.14 + 1.6*F)*1.25*(.7 + .4*wxN(wp.xz*vec2(5.3,4.1))); } }   // lamps drawn out on the wet street
        wxAdd = refl*k*up;
      } else {
        // Far wet ground keeps its sheen and darkening, but drops the puddle noise, rings and lamp streaks.
        vec3 R = reflect(V, vec3(0., 1., 0.)); R.y = abs(R.y);
        float F = .03 + .97*pow(1. - clamp(-V.y, 0., 1.), 4.);
        vec3 refl = mix(wxHor, wxZen, pow(clamp(R.y, 0., 1.), .5))*F + vec3(1.,.93,.8)*pow(max(dot(R, wxSun.xyz), 0.), 220.)*wxSun.w*F*3.;
        wxAdd = refl*(.22*wet)*up;
      }
    }
    if (wxB.z > .004 && wn.y > .4) {
      float n = wxN(wp.xz*1.7)*.5 + wxN(wp.xz*.23 + 3.)*.5, s = smoothstep(.0, .25, wxB.z*1.35 - n*.8 - .08)*smoothstep(.4, .75, wn.y);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74,.77,.83)*(.9+.14*wxN(wp.xz*11.)), s*.93); wxAdd *= 1. - s;
    }
  }
}
`;
  C.lights_lambert_fragment = body + C.lights_lambert_fragment;
  C.lights_phong_fragment = body + C.lights_phong_fragment;
  C.lights_physical_fragment = body + C.lights_physical_fragment;
  C.lights_fragment_end += '\nreflectedLight.indirectDiffuse += wxAdd;';
  for (const k of ['lambert', 'phong', 'standard', 'physical']) Object.assign(THREE.ShaderLib[k].uniforms, {
    wxRoof: { value: t }, wxA: { value: surf.a }, wxB: { value: surf.b }, wxHor: { value: surf.hor }, wxZen: { value: surf.zen }, wxSun: { value: surf.sun },
    lampNear: { value: field.near.texture }, lampA: { value: field.a } });
}

// The roof map on the processor side: painted with the 2D canvas, read back once, so that asking is one array look-up
export class Roofs {
  constructor(ctx) { this.ctx = ctx; this.x = 1e9; this.z = 1e9; this.data = null; this.n = -1; this.age = 0; this.g = surf.canvas.getContext('2d', { willReadFrequently: true }); }
  update(x, z, dt) {
    this.age += dt;
    const moved = Math.abs(x - this.x - SIZE / 2) > 28 || Math.abs(z - this.z - SIZE / 2) > 28;
    if (!moved && !(this.age > 2 && this.n !== this.ctx.tiles.subs.size)) return false;
    this.age = 0; this.n = this.ctx.tiles.subs.size;
    const x0 = this.x = Math.round(x - SIZE / 2), z0 = this.z = Math.round(z - SIZE / 2), g = this.g, k = PX / SIZE;
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, PX, PX); g.setTransform(k, 0, 0, k, -x0 * k, -z0 * k);
    const list = [...this.ctx.geo.solid.near(x, z, SIZE / 2), ...(this.ctx.roofs || [])].sort((a, b) => a.h - b.h);
    for (const b of list) {
      const v = Math.max(0, Math.min(255, Math.round(b.h * 2))); g.fillStyle = `rgb(${v},${v},${v})`; g.beginPath();
      for (const r of b.p) { r.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); }
      g.fill('evenodd');
    }
    this.data = g.getImageData(0, 0, PX, PX).data;
    surf.a[0] = x0; surf.a[1] = z0; surf.tex.needsUpdate = true;
    return true;
  }
  // Height of the roof above this spot in metres, 0 under the open sky (or outside the map)
  at(x, z) {
    const i = Math.floor((x - this.x) * PX / SIZE), j = Math.floor((z - this.z) * PX / SIZE);
    return this.data && i >= 0 && j >= 0 && i < PX && j < PX ? this.data[(j * PX + i) * 4] / 2 : 0;
  }
}
