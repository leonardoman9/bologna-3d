import * as THREE from 'three';
import { patch, lightList } from '../lib/lights.js';
import { envLight } from '../lib/env-light.js';
import { nearLights } from '../lib/near-lights.js';
import { patchWeather } from '../lib/weather-surface.js';
import { nearShadow } from '../lib/near-shadow.js';
import { updateRooms } from '../lib/rooms.js';
import { installGfx } from '../lib/gfx-settings.js';
import * as D from '../lib/sky-dusk.js';
import { skyColor } from '../lib/sky-palette.js';
import { saveKey } from '../lib/game-mode.js';
// Sky, sun, moon and the clock. setTime is called on every frame, so it only does arithmetic on objects made once.
const ramp = l => l.map(([x, c]) => [x, new THREE.Color(c)]);           // colour by height of the sun (sine of its elevation)
const mix = (stops, x, out) => { let i = 0; while (i < stops.length - 2 && x > stops[i + 1][0]) i++; const a = stops[i], b = stops[i + 1]; return out.copy(a[1]).lerp(b[1], THREE.MathUtils.clamp((x - a[0]) / (b[0] - a[0]), 0, 1)); };
const ZEN = ramp([[-.36, '#070d20'], [-.2, '#0d1a3c'], [-.1, '#1d3264'], [-.02, '#38568f'], [.08, '#4a79b6'], [.25, '#4a86c4'], [.8, '#3a7fc8']]);
const HOR = ramp([[-.36, '#1a2136'], [-.2, '#2b3050'], [-.11, '#5c4a6e'], [-.05, '#a8685f'], [.01, '#e8935c'], [.08, '#f2be86'], [.2, '#ecdcc0'], [.4, '#cfdfe8'], [.8, '#c5dcea']]);
const OPP = ramp([[-.36, '#1a2136'], [-.2, '#252c4c'], [-.11, '#3f4470'], [-.05, '#6d6388'], [.01, '#a58fa0'], [.08, '#cdb3aa'], [.2, '#d3d6d6'], [.4, '#cfdfe8'], [.8, '#c5dcea']]);   // horizon away from the sun
const SUN = ramp([[0, '#ff7f45'], [.07, '#ffa266'], [.16, '#ffc48c'], [.35, '#ffe0b8'], [.8, '#fff4e2']]);
const { clamp, smoothstep } = THREE.MathUtils;
export async function add(ctx) {
  installGfx(ctx);                             // presets, manual options and adaptive view distance before any layer reads ctx.quality
  patch(); patchWeather(); nearLights(ctx); lightList(ctx);                     // lamp light and wet ground go into the shared shaders before anything is drawn
  const { scene, camera, renderer, uniforms } = ctx, v3 = () => ({ value: new THREE.Vector3() }), col = () => ({ value: new THREE.Color() });
  const u = { haze: col(), zen: col(), hor: col(), opp: col(), sunC: col(), sun: v3(), moon: v3(), night: uniforms.uNight, low: { value: 0 }, time: { value: 0 },
    wxCover: { value: -.14 }, wxOver: { value: 0 }, wxFog: { value: 0 }, wxFlash: { value: 0 }, wxHor: col(), wxZen: col(),   // written by layers/weather.js
    uDusk: { value: 0 }, uLit: col(), uBelly: col(), uVeilC: col(), uBelt: { value: new THREE.Vector2() }, uDisc: { value: new THREE.Vector2(.99965, .9998) } };
  ctx.skyU = u;
  // Clouds are soft, so they are computed in a small map of the whole sky a few times per second instead of for every pixel.
  // Two maps: the one on screen, and the next one, filled a strip at a time and swapped in when whole (all at once it was a hitch 8 times a second).
  // The cloud map size and cadence come from the «Nuvole» setting: 512 or 1024 px, a strip every 2 to 4 frames.
  // Clouds drift so slowly that the cadence is invisible, and the map shader is heavy.
  const NOISE = `float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }`;
  const STRIPS = 8, cloudSize = () => ctx.gfx?.cloudSize() ?? (ctx.touch || (ctx.quality ?? 2) < 2 ? 512 : 1024), cloudEvery = () => ctx.gfx?.cloudEvery() ?? (ctx.touch || (ctx.quality ?? 2) < 2 ? 3 : 2), cloudTargets = s => [new THREE.WebGLRenderTarget(s, s, { depthBuffer: false }), new THREE.WebGLRenderTarget(s, s, { depthBuffer: false })];
  let SIZE = cloudSize(), cloudMaps = cloudTargets(SIZE), strip = 0, next = 1, first = true, cloudSkip = 0;
  const cloudTime = { value: 0 }, veil = { value: 0 }, cloudAdd = { value: 0 };      // the day's high thin cloud, and more or less of the low
  u.clouds = { value: cloudMaps[0].texture };
  const cloudScene = new THREE.Scene(), cloudCam = new THREE.Camera(), cloudQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { sun: u.sun, time: cloudTime, wxCover: u.wxCover, veil, cloudAdd },
    vertexShader: 'varying vec2 v; void main(){ v = position.xy; gl_Position = vec4(position.xy,0.,1.); }',
    fragmentShader: `uniform vec3 sun; uniform float time, wxCover, veil, cloudAdd; varying vec2 v; ${NOISE}
const mat2 R=mat2(.8,.6,-.6,.8);
float fbm(vec2 p){ float a=n(p)*.5; p=R*p*2.07+3.; a+=n(p)*.25; p=R*p*2.1+9.; a+=n(p)*.14; p=R*p*2.2; return a+n(p)*.075; }
void main(){ float k=dot(v,v), y=(1.-k)/(1.+k); if(y<=0.){ gl_FragColor=vec4(0.); return; } vec2 q=2.*v/(1.+k)/(y+.16)*1.35+vec2(time*.004,time*.0017); q+=.35*n(q*.7);
 float a=fbm(q), b=fbm(q+normalize(sun.xz+1e-4)*.16);                                     // compare with the density towards the sun: which side is lit
 float high=0.; if(veil>0.) high=smoothstep(.42,.8, n(q*vec2(.45,2.6)+vec2(31.,7.))*.65+n(q*vec2(1.3,6.5))*.35)*veil;      // drawn out in long streaks
 gl_FragColor=vec4(smoothstep(.44-wxCover-cloudAdd,.74-wxCover-cloudAdd,a), clamp(.55+(a-b)*4.,0.,1.), high, 1.); }` }));
  cloudQuad.material.userData.noTerrain = true; cloudQuad.frustumCulled = false; cloudScene.add(cloudQuad);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(4500, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, uniforms: u,
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 haze,zen,hor,opp,sunC,sun,moon; uniform sampler2D clouds; uniform float night,time,low,wxOver,wxFog,wxFlash; uniform vec3 wxHor,wxZen,uLit,uBelly,uVeilC; uniform float uDusk; uniform vec2 uBelt, uDisc; varying vec3 d;
${NOISE}
void main(){ vec3 r=normalize(d); float y=max(r.y,0.); vec2 az=normalize(sun.xz+1e-4), rz=normalize(r.xz+1e-4);
 float toSun=clamp(.5+.5*dot(az,rz),0.,1.);      // (straight opposite the sun it came out a hair below 0, and pow() of that is no number: one such pixel blackens all that mirrors the sky)
  vec3 ho=mix(opp,hor,smoothstep(.25,1.,toSun)), c=mix(ho,zen,1.-pow(1.-min(y*1.15,1.),3.2));
 float s=clamp(dot(r,sun),0.,1.), day=1.-night; c+=sunC*(pow(s,60.)*.2+pow(s,7.)*.13+low*pow(toSun,6.)*exp(-y*7.)*.22)*day;   // glare, and a warm band above a low sun
 c+=vec3(.085,.05,.026)*exp(-y*7.)*night;                       // the city lights the haze from below
 float disc=smoothstep(.99965,.9998,s)*day, cl=0.;
 if(uDusk>0.){ disc=mix(disc, smoothstep(uDisc.x,uDisc.y,s)*day, uDusk);      // the low sun is larger and soft at the rim
  if(uBelt.x>0.){ float a=uBelt.x*smoothstep(.55,.05,toSun), k=(y-uBelt.y)*14.;      // opposite the sun: the rose belt, and under it the shadow of the earth
   c=mix(c, vec3(.60,.30,.34), a*.55*exp(-k*k*.5)); c=mix(c, vec3(.075,.11,.21), a*.6*smoothstep(uBelt.y*.95,uBelt.y*.25,y)); } }
 float mo=dot(r,moon); if(mo>.9&&night>0.){ vec3 e=normalize(cross(moon,vec3(0,1,0))),f=cross(e,moon); vec2 q=vec2(dot(r,e),dot(r,f))/.017; float k=dot(q,q);
  c+=vec3(.30,.36,.5)*night*(.5*exp(-k*.03)+.16*smoothstep(.9,1.,mo)); if(k<1.2) c=mix(c,vec3(.93,.93,.86)*(.72+.28*smoothstep(.3,.62,n(q*1.7+4.)*.7+n(q*4.)*.3))*sqrt(max(1.-k*.45,0.)),smoothstep(1.,.9,k)*night); }
 if(y>.015){ vec3 k=textureLod(clouds, r.xz/(1.+r.y)*.5+.5, 0.).rgb; cl=k.x*smoothstep(.015,.2,y); float lit=k.y;
  vec3 dark=mix(mix(ho,zen,.45)*.82,ho,.35*day), bright=mix(vec3(.97,.97,.95),ho*.75+sunC*.38,low); bright=mix(bright,zen*1.5+vec3(.05,.045,.05),night); dark=mix(dark,zen*.9+vec3(.03,.022,.02),night);
  bright+=sunC*pow(s,12.)*.35*day; c+=sunC*disc*3.*(1.-cl);
  if(uDusk>0.){ dark=mix(dark,uBelly,uDusk); bright=mix(bright,uLit+uLit*pow(toSun,6.)*exp(-y*4.)*.3,uDusk);      // lit from below towards the sun
   c=mix(c,uVeilC,k.z*uDusk*.6*smoothstep(.04,.28,y)*(1.-cl)); }      // the high veil stays alight last
  c=mix(c,mix(dark,bright,lit),cl*.8);
  if(night>.3){ vec2 g=r.xz/(y+.35)*95., o=fract(g)-.5; float st=h(floor(g)); c+=smoothstep(.3,1.,night)*step(.982,st)*smoothstep(.2,.0,length(o))*(st-.978)*42.*(.75+.25*sin(time*2.+st*9e3))*smoothstep(.05,.35,y)*(1.-cl); }
 } else c+=sunC*disc*3.;
 if(wxOver>0.){ vec2 k=textureLod(clouds, r.xz/(1.+r.y)*.5+.5, 0.).rg; float m=mix(.5,k.x*.6+k.y*.4,smoothstep(.0,.25,y));
  vec3 deck=mix(wxHor,wxZen,smoothstep(0.,.5,y))*(.8+.4*m)+sunC*pow(s,9.)*.1*day*(1.-.7*m); c=mix(c,deck,wxOver); }
 c=mix(haze,c,smoothstep(0.,.075,y));                          // meets the haze over the far city without a seam
 c=mix(c,haze,wxFog*(1.-.35*smoothstep(.35,.95,y)));      // the towers melt into the same grey as the sky behind them
 if(wxFlash>0.) c+=vec3(.55,.6,.8)*wxFlash*(.35+.65*textureLod(clouds, r.xz/(1.+r.y)*.5+.5, 0.).r);
 gl_FragColor=vec4(min(max(c,0.),vec3(64.)),1.);
 #include <colorspace_fragment>
 gl_FragColor.rgb+=(h(gl_FragCoord.xy*.013)-.5)/255.;            // hides the steps in slow gradients
 }` }));
  dome.material.userData.noTerrain = true; dome.renderOrder = -20; dome.frustumCulled = false; scene.add(dome);
  const env = envLight(ctx, dome);
  const sun = new THREE.DirectionalLight(), hemi = new THREE.HemisphereLight(); scene.add(sun, sun.target, hemi);
  sun.castShadow = (ctx.gfx?.values.shadows ?? 2) > 0; const size = ctx.touch ? 1024 : 2048; sun.shadow.mapSize.set(size, size); sun.shadow.radius = 2.2; sun.shadow.normalBias = .12; sun.shadow.bias = -.00012;
  scene.fog = new THREE.Fog('#cccccc', 200, 5000);
  renderer.shadowMap.autoUpdate = false; sun.shadow.autoUpdate = false;
  const near = nearShadow(scene);      // (after the sun: the shader takes the first light's shadow from the second's map)
  const dir = u.sun.value, moon = u.moon.value, LAT = 44.494 * Math.PI / 180, DEC = 18 * Math.PI / 180;     // a mid-May day
  const aim = (H, dec, out) => out.set(-Math.cos(dec) * Math.sin(H), Math.sin(LAT) * Math.sin(dec) + Math.cos(LAT) * Math.cos(dec) * Math.cos(H), Math.sin(LAT) * Math.cos(dec) * Math.cos(H) - Math.cos(LAT) * Math.sin(dec)).normalize();
  const MOON = new THREE.Color('#9db4ee'), NIGHT_UP = new THREE.Color('#a3abc8'), DUSK_UP = new THREE.Color('#c3b4cc'), DAY_UP = new THREE.Color('#e9eef4'), NIGHT_LO = new THREE.Color('#a08474'), DAY_LO = new THREE.Color('#c6b9aa');
  ctx.lightDir = new THREE.Vector3(0, 1, 0); ctx.sunDir = dir;
  // dawn and dusk (lib/sky-palette.js): the day's colours, laid over the ones above only while the sun is low and the sky clear
  const DUSK_UP_AM = new THREE.Color('#bcc6de'), BLUE_UP = new THREE.Color('#9db2e0'), dusk = new THREE.Color(), rgb = [0, 0, 0];
  const duskColor = (half, what, e) => { skyColor(half, what, e, look[half], rgb); return dusk.setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace); };
  // how clear the sky is: cloud deck, fog and snow put dawn and dusk out by degrees
  const clearness = () => { const n = ctx.weather?.now; return n ? clamp((1 - n.over) * (1 - n.fog) * (1 - (n.snow || 0)), 0, 1) : 1; };
  // Day and night each last ten real minutes, and the low sun of dawn and dusk twice as long as it would (lib/sky-dusk.js).
  const { NOON, DAY_SECONDS, NIGHT_SECONDS } = D;
  ctx.clock = { playing: true, daySeconds: DAY_SECONDS, nightSeconds: NIGHT_SECONDS, minutesPerSecond: 1,
    // the hour it will be `seconds` real seconds from hour `from` (now), at the pace the clock will really keep
    after: (seconds, from = ctx.time) => D.after(from, seconds) };
  // The days are counted so that each has its own dawn and dusk: one more each time the running clock passes 13:12, when
  // nothing of either is on show. The count is kept in the browser; without it (refused storage) the game starts at day 0.
  const DAY_KEY = saveKey('bologna-giorno');
  let dayNumber = 0; try { dayNumber = Math.max(0, parseInt(localStorage.getItem(DAY_KEY), 10) || 0); } catch {}
  const look = D.dayLook(dayNumber);
  ctx.sky = { look, get day() { return dayNumber; }, set day(n) { dayNumber = Math.max(0, n | 0); D.dayLook(dayNumber, look); ctx.setTime(ctx.time); } };
  const newDay = () => { dayNumber++; D.dayLook(dayNumber, look); try { localStorage.setItem(DAY_KEY, String(dayNumber)); } catch {} };
  const advanceClock = dt => {
    const was = ctx.time, t = D.after(was, dt), gone = (t - was + 24) % 24;
    ctx.clock.minutesPerSecond = D.rateAt(t) * 60;     // hours/s -> minutes/s, for any layer that still reads it
    if (gone > 0 && gone < 1 && (NOON - was + 24) % 24 > 0 && (NOON - was + 24) % 24 <= gone && !ctx.photo?.open) newDay();
    ctx.setTime(t);
  };
  ctx.setTime = t => {
    ctx.time = t = ((t % 24) + 24) % 24; const H = (t - 13.2) * Math.PI / 12; aim(H, DEC, dir);
    aim(H + Math.PI - .35, .12, moon);                          // almost full: rises around sunset, high in the small hours
    const e = dir.y, day = smoothstep(e, -.06, .25), night = 1 - smoothstep(e, -.16, .06), low = smoothstep(e, -.16, .02) * (1 - smoothstep(e, .1, .32));
    uniforms.uNight.value = night; if (uniforms.uHour) uniforms.uHour.value = t; u.low.value = low; mix(ZEN, e, u.zen.value); mix(HOR, e, u.hor.value); mix(OPP, e, u.opp.value); mix(SUN, e, u.sunC.value);
    const am = t < NOON, half = am ? 'am' : 'pm', w = D.windowAt(e) * clearness();
    ctx.sky.am = am; ctx.sky.strength = w; ctx.sky.q = look[half].q;
    const low0 = 1 - smoothstep(e, .04, .2); u.uDisc.value.set(.99965 - .0004 * low0, .9998 - .00012 * low0);
    // (skipped on the lowest quality)
    u.uBelt.value.set((ctx.quality ?? 2) > 0 ? smoothstep(e, -.12, -.05) * (1 - smoothstep(e, .02, .09)) * (.55 + .45 * look[half].q) : 0, Math.max(.035, .055 - 1.1 * e));
    u.uDusk.value = w; veil.value = look[half].veil * D.windowAt(e); cloudAdd.value = look[half].cloud * D.windowAt(e);
    if (w > 0) { u.uLit.value.copy(duskColor(half, 'lit', e)); u.uBelly.value.copy(duskColor(half, 'dark', e)); u.uVeilC.value.copy(duskColor(half, 'lit', e + .06)); }
    if (w > 0) { u.zen.value.lerp(duskColor(half, 'zen', e), w); u.hor.value.lerp(duskColor(half, 'hor', e), w); u.opp.value.lerp(duskColor(half, 'opp', e), w); u.sunC.value.lerp(duskColor(half, 'sun', e), w); }
    const moonlit = e < -.03; if (moonlit) sun.color.copy(MOON); else sun.color.copy(u.sunC.value);
    sun.intensity = moonlit ? .62 * smoothstep(-e, .03, .2) * smoothstep(moon.y, .06, .3) : 3.7 * smoothstep(e, -.02, .2);
    ctx.lightDir.copy(moonlit ? moon : dir); ctx.lightDir.y = Math.max(ctx.lightDir.y, .05); ctx.lightDir.normalize();
    hemi.color.copy(NIGHT_UP).lerp(dusk.copy(DUSK_UP).lerp(DUSK_UP_AM, am ? clearness() : 0), low * .8).lerp(DAY_UP, day);
    if (w > 0) hemi.color.lerp(BLUE_UP, .45 * low * w * look[half].q);      // warm sun, bluish shadows
    hemi.groundColor.copy(NIGHT_LO).lerp(DAY_LO, day); hemi.intensity = 1.3 + .95 * day + .95 * low * (1 - day);
    if (ctx.fine) { sun.intensity *= 1.18; hemi.intensity *= 1 - .24 * day; }      // post pass (Alta/Elevata): less flat, the sun models the walls
    renderer.toneMappingExposure = (1.05 + .12 * night) * (ctx.fine && ctx.cinematic && ctx.gradeExposure || 1);
    ctx.weatherLight?.(sun, hemi);
  };
  const paintClouds = (map, y, h) => { const t = renderer.getRenderTarget(); map.scissorTest = true; map.scissor.set(0, y, SIZE, h); renderer.setRenderTarget(map); renderer.render(cloudScene, cloudCam); renderer.setRenderTarget(t); };
  function drawClouds() {
    const wanted = cloudSize();
    if (wanted !== SIZE) {      // quality changed (or came from the saved settings): build the two maps at the size it asks for
      for (let i = 0; i < cloudMaps.length; i++) cloudMaps[i].dispose();
      SIZE = wanted; cloudMaps = cloudTargets(SIZE); strip = 0; next = 1; first = true; cloudSkip = 0;
    }
    if (first) { first = false; cloudTime.value = u.time.value; paintClouds(cloudMaps[0], 0, SIZE); u.clouds.value = cloudMaps[0].texture; return; }
    if (cloudSkip++ % cloudEvery()) return;      // phone/low: every third frame; desktop: every other
    if (!strip) cloudTime.value = u.time.value;      // one instant for the whole map, or the strips would not meet
    paintClouds(cloudMaps[next], strip * SIZE / STRIPS, SIZE / STRIPS);
    if (++strip === STRIPS) { strip = 0; u.clouds.value = cloudMaps[next].texture; next = 1 - next; }
  }
  ctx.setTime(9.5);
  const f = new THREE.Vector3(), c = new THREE.Vector3(), used = new THREE.Vector3(); let X = 1e9, Z = 0, HS = 0, area = 120, lastTime = ctx.time, lastNearOn = false; const LX = new THREE.Vector3(), LY = new THREE.Vector3();
  return (dt, now) => {
    updateRooms(ctx, dt, uniforms.uNight.value, Math.min(1, (ctx.weather?.rain || 0) + (ctx.weather?.snow || 0)));
    if (ctx.clock.playing && !ctx.clock.held) advanceClock(dt);
    ctx.gfx?.update(dt, now);                    // adaptive view distance eases towards its context (street, tower, flight)
    const high = ctx.mode === 'walk' ? ctx.viewHigh || 0 : camera.position.y, dusk = u.low.value;
    const fog = ctx.gfx?.fogRange(dusk) ?? { near: 200 + high * 1.5, far: (5000 - 1500 * dusk) + high * 5 };
    scene.fog.near = fog.near; scene.fog.far = fog.far;
    if (ctx.sky.am && ctx.sky.strength > 0) scene.fog.far *= 1 - .2 * look.am.mist * ctx.sky.strength;      // a little low haze at dawn
    dome.position.copy(camera.position); u.time.value = now % 5000; env.update(dt);
    drawClouds();
    camera.getWorldDirection(f);
    { const l = Math.hypot(f.x, f.z) * Math.hypot(dir.x, dir.z) + 1e-5; scene.fog.color.copy(u.opp.value).lerp(u.hor.value, smoothstep(.5 + .5 * (f.x * dir.x + f.z * dir.z) / l, .25, 1)); const g = uniforms.uNight.value, k = scene.fog.color; k.r += .085 * g; k.g += .05 * g; k.b += .026 * g; u.haze.value.copy(k); }   // haze has the colour of the sky behind it
    // Aim the shadow area at what the camera sees; redraw it only when that changes, or when the sun has moved
    // by about one step of the shadow map. Small steps are cheap up close and make the shadows creep instead of jump.
    const hgt = camera.position.y, walk = ctx.mode === 'walk';
    const raw = clamp(hgt * 1.5, 120, 1800); if (raw > area || raw < area * .55) area = clamp(raw * 1.3, 120, 1800);      // in steps: resizing it on every frame of a zoom made all shadows shimmer
    const half = walk ? (ctx.viewHigh ? 300 : 95) : area, grid = half / 6;
    if (walk) c.copy(camera.position).addScaledVector(f.setY(0).normalize(), 55); else { const k = f.y < -.05 ? Math.min(-hgt / f.y, half * 1.3) : half * .8; c.copy(camera.position).addScaledVector(f, k); }
    const hs = Math.round(half / 20) * 20; c.set(Math.round(c.x / grid) * grid, 0, Math.round(c.z / grid) * grid);
    const step = walk ? .0022 : .0045 + half * 3e-6, turned = used.distanceToSquared(ctx.lightDir) > step * step && sun.intensity > 0;
    // while the menu or the map is open (dt = 0) nothing moves: redraw the near map only when the time slider, the quality or a dirty shadow asks for it
    const timeChanged = ctx.time !== lastTime; lastTime = ctx.time;
    const shadowLevel = ctx.gfx?.values.shadows ?? 2, wantShadow = shadowLevel > 0;
    if (sun.castShadow !== wantShadow) { sun.castShadow = wantShadow; ctx.shadowsDirty = true; }
    const nearOn = shadowLevel >= 2 && !ctx.noNear && sun.intensity > 0 && !ctx.touch;
    if (dt > 0 || timeChanged || ctx.shadowsDirty || nearOn !== lastNearOn) {
      lastNearOn = nearOn;
      if (near(nearOn, ctx)) renderer.shadowMap.needsUpdate = true;
    }
    if (c.x === X && c.z === Z && hs === HS && !turned && !ctx.shadowsDirty) return; X = c.x; Z = c.z; HS = hs; ctx.shadowsDirty = false; used.copy(ctx.lightDir);
    const s = sun.shadow.camera; s.left = s.bottom = -hs; s.right = s.top = hs; s.near = 10; s.far = 6000; sun.shadow.normalBias = Math.max(.12, hs * 2 / size * 1.3); s.updateProjectionMatrix();
    c.y = ctx.geo.height?.(c.x, c.z) ?? 0;
    // move in whole shadow pixels, seen from the light, so that edges stay where they are when the area follows the camera
    { const texel = hs * 2 / size, L = ctx.lightDir; LX.set(0, 1, 0).cross(L).normalize(); LY.copy(L).cross(LX); const a = c.dot(LX), b = c.dot(LY); c.addScaledVector(LX, Math.round(a / texel) * texel - a).addScaledVector(LY, Math.round(b / texel) * texel - b); if (Math.abs(c.y) < 1e-5) c.y = 1e-4; } sun.target.position.copy(c); sun.position.copy(c).addScaledVector(ctx.lightDir, 3000); sun.target.updateMatrixWorld(); renderer.shadowMap.needsUpdate = sun.shadow.needsUpdate = true;
  };
}
