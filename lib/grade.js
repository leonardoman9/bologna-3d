// «Bologna Cinematic»: the film colour of Elevata (also selectable on its own). ACES Filmic does the tone mapping; lib/fine-pass.js then grades
// with the numbers below. One preset for each light of the city, mixed by the hour and the weather, so nothing jumps.
// Change the numbers here: they are all the look is made of.
import * as THREE from 'three';

//   exposure   before tone mapping (1 = as the sky layer sets it)      contrast  0..1 of an S curve
//   warm       white balance: + warmer, - colder                        saturation  of every colour
//   brick      more colour for reds, terracotta and ochre only           shadows / lights  tint of the dark and the bright
//   glow       halo round what is very bright                            vignette  darkening of the corners
//   grain      film grain (0 = none)
export const PRESETS = {
  day:    { exposure: .82, contrast: .30, warm: .022, saturation: .93, brick: .17, shadows: [.93, .975, 1.075],  lights: [1.05, 1.008, .94],  glow: .20, vignette: .12, grain: .008 },
  sunset: { exposure: .86, contrast: .32, warm: .034, saturation: .94, brick: .14, shadows: [.91, .955, 1.11],   lights: [1.07, .995, .90],   glow: .30, vignette: .14, grain: .008 },
  dawn:   { exposure: .87, contrast: .26, warm: .008, saturation: .93, brick: .12, shadows: [.93, .975, 1.085],  lights: [1.045, .998, .975],  glow: .24, vignette: .12, grain: .008 },      // cooler and cleaner than the evening
  night:  { exposure: .95, contrast: .22, warm: -.012, saturation: .91, brick: .10, shadows: [.91, .975, 1.13],  lights: [1.05, .998, .93],   glow: .46, vignette: .17, grain: .012 },
  cloudy: { exposure: .90, contrast: .24, warm: .008, saturation: .92, brick: .18, shadows: [.955, .99, 1.045],  lights: [1.015, 1.0, .985],  glow: .15, vignette: .12, grain: .008 },
  rain:   { exposure: .94, contrast: .28, warm: -.022, saturation: .89, brick: .15, shadows: [.92, .985, 1.09],  lights: [1.0, 1.0, 1.0],     glow: .26, vignette: .15, grain: .010 },
  fog:    { exposure: .90, contrast: .14, warm: .008, saturation: .84, brick: .12, shadows: [1.0, 1.005, 1.02],  lights: [1.01, 1.0, .99],    glow: .34, vignette: .10, grain: .008 },      // flat and pale; the dark paving stays dark
  snow:   { exposure: .88, contrast: .24, warm: -.012, saturation: .90, brick: .14, shadows: [.95, .99, 1.07],   lights: [.995, 1.0, 1.01],   glow: .22, vignette: .12, grain: .008 },      // a little darker, or the white burns
};
const smooth = (x, a, b) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function grade(ctx) {
  const now = structuredClone(PRESETS.day), keys = Object.keys(now);
  const blend = (to, k) => { if (k <= 0) return; for (const key of keys) { const v = to[key]; if (Array.isArray(v)) for (let i = 0; i < 3; i++) now[key][i] += (v[i] - now[key][i]) * k; else now[key] += (v - now[key]) * k; } };
  const uniforms = {
    cine: { value: 0 }, contrast: { value: 0 }, warm: { value: 0 }, saturation: { value: 1 }, brick: { value: 0 }, shadows: { value: new THREE.Vector3() }, lights: { value: new THREE.Vector3() },
    glow: { value: .2 }, vignette: { value: .1 }, grain: { value: 0 }, seed: { value: 0 }, soft: { value: 0 },
  };
  return {
    uniforms,
    // once a frame, before the picture is finished
    update() {
      const night = ctx.uniforms.uNight.value, low = ctx.skyU?.low.value || 0, w = ctx.weather?.now;
      for (const key of keys) { const v = PRESETS.day[key]; if (Array.isArray(v)) for (let i = 0; i < 3; i++) now[key][i] = v[i]; else now[key] = v; }
      // the low sun: morning or evening, a little more on the days that are worth it
      blend(ctx.sky?.am ? PRESETS.dawn : PRESETS.sunset, low * (.8 + .3 * (ctx.sky?.q ?? .5))); blend(PRESETS.night, night);
      if (w) {
        blend(PRESETS.cloudy, Math.max(w.over, w.fog, Math.max(0, w.cover)) * (1 - night * .7));
        const rain = Math.min(1, (ctx.weather.rain || 0) * 2.5), out = 1 - (ctx.weather.inside || 0);      // fog and snow do not tint a room
        const fog = smooth(w.fog, .45, .95) * out, snow = Math.max(ctx.weather.snow || 0, ctx.weather.snowCover || 0) * out;
        blend(PRESETS.rain, rain); blend(PRESETS.snow, snow * (1 - night * .5)); blend(PRESETS.fog, fog * (1 - night * .85));      // by night the dark stays dark
        now.saturation -= .2 * fog * night;      // and colours are poor in it
        now.glow += Math.max(0, .38 - now.glow) * Math.max(rain, fog) * night;      // in wet or thick air at night the lights bleed
        uniforms.soft.value = Math.max(rain, fog, snow);
      }
      for (const key of keys) { if (key === 'exposure') continue; const u = uniforms[key].value; if (Array.isArray(now[key])) u.fromArray(now[key]); else uniforms[key].value = now[key]; }
      uniforms.seed.value = (uniforms.seed.value + .618) % 1;
      ctx.gradeExposure = now.exposure;
    },
  };
}

// The part of the final shader that grades: c is the tone-mapped, screen-encoded colour
export const GRADE = `
uniform float cine, contrast, warm, saturation, brick, vignette, grain, seed, soft; uniform vec3 shadows, lights;
vec3 bologna(vec3 c, vec2 q) {
  c *= vec3(1. + warm, 1. + warm * .25, 1. - warm);
  c = mix(c, c * c * (3. - 2. * c), contrast);
  float L = dot(c, vec3(.2126, .7152, .0722));
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), chroma = hi - lo;
  // reds, terracotta, ochre: red above green above blue. Skin is in the family too, so the push stays small and fades for pale tones
  float family = chroma > .001 && c.r >= hi ? clamp((c.g - c.b) / chroma, -.2, 1.) : -1.;
  float brickness = step(-.2, family) * (1. - smoothstep(.55, .85, family)) * smoothstep(.12, .35, chroma);
  c = mix(vec3(L), c, saturation + brick * brickness);
  c *= mix(shadows, vec3(1.), smoothstep(.0, .55, L)) * mix(vec3(1.), lights, smoothstep(.35, .95, L));
  c *= 1. - vignette * smoothstep(.42, .95, length(q - .5));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + seed * 97., vec2(.06711056, .00583715)))) - .5) * grain * (1. - L * .7);
  return c;
}`;
