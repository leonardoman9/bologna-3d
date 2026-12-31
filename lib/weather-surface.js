import * as THREE from 'three';
import { field } from './lights.js';
// Wet ground, puddles and lying snow on every lit surface, from one patch of the shared shader chunks (like the lamp light).
// What is under a roof stays dry: a small top-down map of the heights of the buildings around the viewer says what the sky
// reaches. The same map keeps rain and snow out of porticoes and rooms. patchWeather() must run before the first compile.
export const SIZE = 192, PX = 384;                   // metres covered and pixels of the roof map
export const surf = {
  a: new Float32Array([0, 0, 1 / SIZE, 0]),          // roof map corner x, z, 1 / size, time in seconds
  b: new Float32Array(4),                            // wetness, puddles, snow cover, rain falling now
  c: new Float32Array([0, 0, 0, 2]),                 // w: the «Superfici bagnate» setting (lib/gfx-settings.js)
  box: new Float32Array(24), boxL: new Float32Array(12),      // the sections of the bus or tram the eye is in: x, z, cos, sin and half width, half length
  hor: new Float32Array(3), zen: new Float32Array(3), sun: new Float32Array([0, 1, 0, 0]),   // sky seen in the puddles; sun direction and strength
  canvas: null, tex: null, noise: null,
};
// The noise of the wet ground and the snow, baked once in a tile that repeats: smooth blobs in R (8 cells across the tile),
// finer ones in G (32), grain in B (128), a random value per texel in A. With its mipmaps it fades by itself far away
// instead of shimmering, and one look-up costs less than the hashes it replaces.
function noiseTexture() {
  const S = 256, d = new Uint8Array(S * S * 4); let seed = 1905;
  const rnd = () => { seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const grid = n => { const g = Float32Array.from({ length: n * n }, rnd), at = (i, j) => g[(j % n) * n + i % n];
    return (x, y) => { const u = x * n / S, v = y * n / S, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b);
      return (at(i, j) * (1 - s) + at(i + 1, j) * s) * (1 - t) + (at(i, j + 1) * (1 - s) + at(i + 1, j + 1) * s) * t; }; };
  const r = [grid(8), grid(16)], g = [grid(32), grid(64)], b = grid(128);
  for (let y = 0, k = 0; y < S; y++) for (let x = 0; x < S; x++, k += 4) {
    d[k] = 255 * (r[0](x, y) * .7 + r[1](x, y) * .3); d[k + 1] = 255 * (g[0](x, y) * .7 + g[1](x, y) * .3); d[k + 2] = 255 * b(x, y); d[k + 3] = 255 * rnd(); }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; t.clone = () => t;
  return t;
}
// GLSL shared with the streaks of the lamps (lib/wet-streaks.js): the noise tile and where the puddles lie.
// wxT(p, s): the tile laid s times per metre; wxPix (metres of ground a pixel covers, times 256) picks the mipmap,
// because inside a branch the derivatives are not defined
export const POND = `float wxPix = 0.;
vec4 wxT(vec2 p, float s){ return textureLod(wxNoise, p*s, log2(max(1., wxPix*s))); }
float wxLow(vec2 p){ return wxT(p, .047).r*.65 + wxT(p + vec2(37., 11.), .131).r*.35; }
float wxMark(float n, vec2 p, float yb){ return n + (yb - 1.)*.28 + (wxT(p, .43).g - .5)*.045; }
`;
export function patchWeather() {
  if (surf.tex) return;
  const c = surf.canvas = document.createElement('canvas'); c.width = c.height = PX;
  const t = surf.tex = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.clone = () => t;
  surf.noise = noiseTexture();
  const C = THREE.ShaderChunk;
  C.lights_pars_begin = `uniform sampler2D wxRoof, wxNoise; uniform vec4 wxA, wxB, wxC, wxSun; uniform vec3 wxHor, wxZen; vec3 wxAdd = vec3(0.); float wxKeep = 1.;      // wxKeep < 1: a wheel track, where the snow is pressed to slush (layers/streets.js)
uniform vec4 wxBox[6]; uniform vec2 wxBoxL[6];
float wxH(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
` + POND + C.lights_pars_begin;
  const body = `
#ifndef NO_WX
if (wxB.x + wxB.z > .004) {
  vec3 wp = cameraPosition - vViewPosition*mat3(viewMatrix), wn = normal*mat3(viewMatrix);
  // The roof map holds the height in red and "something is above" in green: the green, filtered, gives the dry ground a soft
  // edge half a metre wide, and red over green is the height of that roof. A wall looks just in front of itself.
  vec2 uv = (wp.xz + wn.xz*.7 - wxA.xy)*wxA.z, rf = max(abs(uv.x-.5), abs(uv.y-.5)) < .5 ? textureLod(wxRoof, uv, 0.).rg : vec2(0.);
  float open = 1. - rf.g*clamp((rf.r*127.5/max(rf.g, .004) - .8 - vLampY)*2., 0., 1.), up = smoothstep(.55, .9, wn.y);
  if (wxBoxL[0].x > 0.) for (int i = 0; i < 6; i++) { vec2 d = wp.xz - wxBox[i].xy, c = wxBox[i].zw;      // the inside of the bus or tram one is in is dry
    if (vLampY < 3.6 && abs(d.x*c.x - d.y*c.y) < wxBoxL[i].x && abs(d.x*c.y + d.y*c.x) < wxBoxL[i].y) open = 0.; }
  if (open > .004) {
    vec3 dv = wp - cameraPosition; float camDist = length(dv); vec3 V = dv/max(camDist, .001);
    wxPix = camDist*.27/sqrt(max(-V.y, .1));
    // where the ground is low (n high): water comes there first, in wide soft patches, and leaves last
    float n = up > 0. ? wxLow(wp.xz) : .5;
    float wet = mix(wxB.x, smoothstep((1.-n)*.55, (1.-n)*.55 + .45, wxB.x), up)*open*(1.-.65*wxB.z);
    diffuseColor.rgb *= 1. - wet*mix(.14, lampA.w > 0. ? .5 : .4, up);      // at night wet stone is dark, and what shines on it is the mirrored light
    if (up > 0. && wet > .003) {
      float nearWet = 1. - smoothstep(35., 70., camDist), pud = 0.;
      // Puddles only form at street level (vLampY < .6), with a damp rim around them
      if (vLampY < .6 && nearWet > 0. && wxC.w > .5) {
        // a ragged but clear edge: water ends in a line, a soft pale blot would read as a stain
        float yb = wxB.y*nearWet*open, m = wxMark(n, wp.xz, yb), any = smoothstep(0., .2, yb)*up;
        pud = smoothstep(.59, .69, m)*any;
        diffuseColor.rgb *= (1. - .14*smoothstep(.54, .65, m)*any*(1. - pud))*(1. - .2*pud);
      }
      vec3 N = vec3(0., 1., 0.);
      if (pud > .02) {
        N.xz = (vec2(wxT(wp.xz, .28).g, wxT(wp.xz + vec2(1.7, 2.3), .28).g) - .5)*.025*nearWet;
        if (wxC.w > 1.5 && wxB.w > .02 && pud > .25 && camDist < 22.) {       // where drops fall into a puddle: the mirror trembles in a small ring
          vec2 q = wp.xz*2.2, id = floor(q); float h = wxH(id), t = fract(wxA.w*(1.1 + h*.5) + h*7.);
          vec2 d = fract(q) - .5 - (vec2(wxH(id + 3.), wxH(id + 9.)) - .5)*.5; float r = length(d);
          N.xz += d/(r + .02)*(1. - smoothstep(0., .035, abs(r - t*.2)))*(1. - t)*step(1. - wxB.w, h*.999 + .001)*.17; }
      }
      vec3 R = reflect(V, normalize(N)); R.y = abs(R.y);
      float graze = 1. - clamp(-V.y, 0., 1.), F = mix(.03 + .97*pow(graze, 4.), .08 + .92*pow(graze, 3.), pud);      // still water reads as a mirror from further up
      // the light of the lamps standing on the far side of this spot, broad and smooth: the glow around their streaks
      vec3 l = vec3(0.);
      if (lampA.w > 0. && vLampY < 1.35) { vec2 a = (wp.xz + V.xz*min(3.5/max(-V.y, .16), 12.) - lampA.xy)*lampA.z;
        if (max(abs(a.x), abs(a.y)) < .5) l = textureLod(lampNear, a + .5, 0.).rgb; }
      vec3 sky = mix(wxHor, wxZen, sqrt(clamp(R.y, 0., 1.)));
      if (pud > 0.) {      // a puddle mirrors the fronts of the houses too: a dark ragged skyline with its lit windows, the sky above
        float a = atan(R.z, R.x)*.3183, night = min(lampA.w, 1.), roofline = .05 + (.22 + .2*night)*textureLod(wxNoise, vec2(a*2., .37), 0.).r + .09*step(.5, textureLod(wxNoise, vec2(a, .81), 0.).g);
        vec3 fronts = wxHor*vec3(.42, .3, .23);
        fronts += (vec3(.07, .042, .024) + l/(1. + l.r + l.g + l.b)*.28)*night;      // lit fronts over the street: a puddle at night is never a black hole
        if (night > 0.) { vec2 w = vec2(a*28., R.y*13.), f = abs(fract(w) - .5);
          fronts += vec3(1., .66, .34)*.22*step(.76, wxH(floor(w) + 17.))*(1. - smoothstep(.02, .48, f.x))*(1. - smoothstep(.08, .5, f.y))*smoothstep(.04, .12, R.y)*night; }      // dim and soft: water shakes it
        sky = mix(sky, mix(fronts, sky, smoothstep(roofline - .02, roofline + .02, R.y)), pud);
      }
      vec3 refl = sky*F + vec3(1.,.93,.8)*pow(max(dot(R, wxSun.xyz), 0.), 220.)*wxSun.w*F*3.;
      // by day the water is thin and the stone shows through it: a full mirror of the grey sky read as paper stuck on the road
      wxAdd = refl*mix(.22*wet, min(1., wet*1.2)*mix(.68, 1., min(lampA.w, 1.)), pud)*up;
      // the broad glow belongs to the rough stone: a puddle is a mirror, a lamp in it is a sharp image (its streak), not a wash
      wxAdd += min(l/(1. + .45*(l.r + l.g + l.b))*lampA.w*(.10 + .55*F), vec3(.35))*(1. - smoothstep(1.25, 1.35, vLampY))*(1. - smoothstep(60., 120., camDist))*.3*wet*(1. - pud)*up;
    }
    // lying snow: on what faces the sky (roofs, sills, bonnets, the ground), only a veil low on the walls
    if (wxB.z > .004 && (wn.y > .45 || vLampY < .35)) {
      float c = wxB.z, flat_ = smoothstep(.45, .8, wn.y);
      float big = wxT(wp.xz + vec2(9., 4.), .052).g*.5 + wxT(wp.xz, .029).r*.5, grain = wxC.w > .5 ? wxT(wp.xz, .9).b : .5;
      // three stages: a dusting in the grain of the stone, patches with ragged edges that join, then a cover with a few thin spots
      float s = max(smoothstep(-.08, .42, c*1.15 - big*.85 - (grain - .5)*.5), .6*smoothstep(0., .25, c)*smoothstep(.42, .72, grain))*flat_;
      s = max(s, .12*c*(1. - smoothstep(.15, .35, vLampY))*(1. - flat_))*open;
    #ifdef WX_SNOW
      s *= WX_SNOW;      // people: a sprinkling on heads and shoulders, not a white cap
    #endif
      float slush = clamp((wxKeep - .45)/.55, 0., 1.);
      // barely blue in the hollows (strong patches read as stains), with the grain of crumbled snow
      vec3 snow = mix(vec3(.76, .80, .88), vec3(.83, .85, .89), smoothstep(.3, .72, wxT(wp.xz + vec2(5., 17.), .23).g))*(.9 + .18*wxT(wp.xz, .086).b);
      vec3 lying = mix(vec3(.42, .41, .4), snow, slush);
      if (lampA.w > 0.) {      // at night under the lamps the white would burn out: the stronger the light there, the less the snow takes of it
        vec2 a = (wp.xz - lampA.xy)*lampA.z; vec3 l = max(abs(a.x), abs(a.y)) < .5 ? textureLod(lampNear, a + .5, 0.).rgb : vec3(0.);
        lying /= 1. + 1.8*max(dot(l, vec3(.333))/(1. + .16*(l.r + l.g + l.b))*lampA.w*.318 - .2, 0.);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, lying, s*.93*mix(.75, 1., slush));
      normal = normalize(mix(normal, viewMatrix[1].xyz, s*.75*flat_));      // the joints of the paving are filled: the light lies soft on it
      wxAdd *= 1. - s;
    }
  }
}
#endif
`;
  C.lights_lambert_fragment = body + C.lights_lambert_fragment;
  C.lights_phong_fragment = body + C.lights_phong_fragment;
  C.lights_physical_fragment = body + C.lights_physical_fragment;
  C.lights_fragment_end += '\nreflectedLight.indirectDiffuse += wxAdd;';
  for (const k of ['lambert', 'phong', 'standard', 'physical']) Object.assign(THREE.ShaderLib[k].uniforms, {
    wxRoof: { value: t }, wxNoise: { value: surf.noise }, wxA: { value: surf.a }, wxB: { value: surf.b }, wxC: { value: surf.c }, wxHor: { value: surf.hor }, wxZen: { value: surf.zen }, wxSun: { value: surf.sun },
    wxBox: { value: surf.box }, wxBoxL: { value: surf.boxL }, lampNear: { value: field.near.texture }, lampA: { value: field.a } });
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
      const v = Math.max(0, Math.min(255, Math.round(b.h * 2))); g.fillStyle = `rgb(${v},255,0)`; g.beginPath();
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
