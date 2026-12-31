import * as THREE from 'three';
import { openable } from './openings.js';
import { surfaced, SF } from './surfaces.js';
// Which real material a pixel of the city's walls and roofs is made of (lib/surfaces.js), plus the wear of an old town.
// Kinds as in lib/meshbuilder.js (below 20) and lib/places-kit.js (20 and up)
const SURFACE = `
vec3 surfaceOf(vec3 c, float kind, float sd) {
  if (sfOn < .5) return c;
  bool bays = (kind > .5 && kind < 6.5) || abs(kind-12.) < .5 || abs(kind-9.) < .5;
  vec2 p = vec2(bays ? vF.x*vI.w : vF.x, vF.y), dx = dFdx(p), dy = dFdy(p);
  float layer = -1., metres = 2.6, amount = 1., relief = 1., wall = 0.;
  if (kind < -.5) { layer = ${SF.GRAVEL}.; metres = 2.2; amount = .8; relief = .7; }
  else if (kind < .5) { layer = ${SF.ROOF}.; metres = 2.6; amount = .75; relief = 1.3; }
  else if (kind < 6.5 || abs(kind-12.) < .5) { wall = 1.; if (sfBrick || (kind > 3.5 && kind < 5.5)) { layer = ${SF.BRICK}.; metres = 1.5; amount = .5; relief = .8; } else layer = ${SF.PLASTER}.; }
  else if (kind < 7.5) { layer = ${SF.PLASTER}.; wall = .6; }
  else if (kind < 8.5) { layer = ${SF.BRICK}.; metres = 1.5; amount = .5; wall = .6; }
  else if (kind < 9.5) { layer = ${SF.PLASTER}.; wall = .6; }
  else if (kind < 10.5) { layer = ${SF.WOOD}.; metres = 1.4; p = p.yx; dx = dx.yx; dy = dy.yx; amount = .8; }
  else if (kind < 11.5) { layer = ${SF.STONE}.; metres = 1.6; relief = .9; }
  else if (kind < 19.5) return c;
  else if (kind < 20.5 || abs(kind-26.) < 1.5 || abs(kind-29.) < .5 || abs(kind-35.) < .5) { layer = ${SF.BRICK}.; metres = 1.5; amount = .45; wall = .6; }
  else if (kind < 22.5 || abs(kind-28.) < .5 || abs(kind-36.) < .5 || abs(kind-38.) < .5 || abs(kind-40.) < .5 || abs(kind-42.) < .5) { layer = ${SF.STONE}.; metres = 1.8; amount = .7; relief = .8; wall = .4; }
  else if (kind < 23.5) { layer = ${SF.PLASTER}.; wall = .8; }
  else if (abs(kind-33.) < .5 || abs(kind-43.) < .5) { layer = ${SF.WOOD}.; metres = 1.3; p = p.yx; dx = dx.yx; dy = dy.yx; amount = .55; relief = .6; }
  else if (abs(kind-39.) < .5) { layer = ${SF.ROOF}.; metres = 2.4; amount = .6; }
  else return c;
  if (sfW == 0.) { sfSlope = vec2(0.); sfAO = 1.; sfGloss = 0.; sfRough = 1.; return c; }      // a pane covers this pixel entirely: no wall to read
  amount *= sfW; relief *= sfW; wall *= sfW;
  if (wall > 0.) {
    float y = p.y, big = vn(p*vec2(.23,.31)+sd*31.), run = vn(vec2(p.x*5.5+sd*19., p.y*.45)), mid = .5+.5*(run-.5);      // what varies follows the vertical: the photograph gives the grain
    c *= 1. + wall*((big-.5)*.14 + (mid-.5)*.07 - .07*smoothstep(.55,.85,run)*smoothstep(.35,.7,big));      // uneven limewash and faint rain streaks: the colour stays the house's own
    float damp = smoothstep(1.3, .0, y - (mid-.5)*.9);      // the foot is darker and greyer: splashes and damp
    c = mix(c, vec3(dot(c, vec3(.3,.55,.15)))*vec3(.72,.68,.60), damp*.4*wall);
  }
  if (layer >= 0.) c *= sfPut(layer, p/metres, dx/metres, dy/metres, amount, relief, 0.);
  if (abs(layer-${SF.BRICK}.) < .5) c *= 1.+.017*min(relief,1.);      // deeper mortar without a darker wall
  sfGloss *= sfW;
  return c;
}
`;
// How strong a lit window is (1 = the old cream white): the same factor near (here), far (layers/buildings.js) and on the
// curtains of the hand-made places (lib/places-kit.js), low enough for the warm tint to read after tone mapping
export const WINDOW_LIGHT = '.45';
// One material draws every wall and roof: windows, shutters, porticoes, brick and tiles are computed in the shader.
export function facadeMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  m.userData.inside = true;      // lib/breach-switch.js: two-sided while something is open
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uniforms.uNight; s.uniforms.uHour = uniforms.uHour || { value: 12 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aUv; attribute vec4 aInfo; varying vec2 vF; varying vec4 vI;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aUv; vI = aInfo;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight, uHour; varying vec2 vF; varying vec4 vI; vec3 gGlow; float gGlass = 0.;
float sfW = 1.; bool sfBrick = false;      // how much of this pixel is bare wall (not glass, shutter or door)
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float shopShutter(float h, float seed) { float opening = 7.3 + fract(seed*37.)*1.7; float closing = 19.5 + fract(seed*71.)*2.; return 1. - smoothstep(opening, opening+.35, h) + smoothstep(closing, closing+.35, h); }
float band(float d, float w, float a){ return 1. - smoothstep(w-a, w+a, abs(d)); }
float box2(vec2 p, vec2 b, vec2 a){ return band(p.x,b.x,a.x)*band(p.y,b.y,a.y); }
// Stripes averaged over the width w of a pixel (x and w in periods, d = share that is on): they blur instead of flickering
float pulse(float x, float d, float w){ w = max(w,1e-3); vec2 e = vec2(x-.5*w, x+.5*w), i = floor(e)*d+min(fract(e),d); return clamp((i.y-i.x)/w,0.,1.); }
vec3 brick(vec3 c, vec2 p, vec2 a){
  if (sfOn > .5) return c;      // real bricks come from the texture (surfaceOf)
  float row = floor(p.y/.09); vec2 q = vec2(p.x/.3 + .5*mod(row,2.), p.y/.09);
  float fade = clamp(1.2 - max(a.y,a.x*.4)/.035, 0., 1.);
  vec2 f = abs(fract(q)-.5); float mortar = max(smoothstep(.40,.48,f.y), smoothstep(.46,.49,f.x));
  return c * (1. + fade*((h21(floor(q))-.5)*.3 + mortar*.28)); }
${SURFACE}`).replace('#include <opaque_fragment>', '#include <opaque_fragment>\nif (!gl_FrontFacing) gl_FragColor.rgb = vec3(.16,.12,.09);').replace('#include <color_fragment>', `#include <color_fragment>
{
  gGlow = vec3(0.); vec3 c = diffuseColor.rgb; float kind = floor(vI.y+.5), sd = vI.z, H = vI.x; bool grand = fract(vI.y+.5) > .6, oldBrick = !grand && fract(vI.y+.5) > .52;   // oldBrick: bare brick that keeps its shutters (+.06)
  /* places */ if (kind < -.5) {                                // flat modern roof
    c *= .85 + .2*vn(vF*.6) + .1*vn(vF*4.);
  } else if (kind < .5) {
    vec2 a = fwidth(vF)+1e-4; float fade = clamp(1.2-a.x/.12,0.,1.);
    float rib = abs(fract(vF.x/.24)-.5)*2.;
    c *= .86 + .28*vn(vF*vec2(.9,.35)+sd*50.) ; c *= 1. + fade*(rib*.42-.26) ;
    c *= 1. + clamp(1.2-a.y/.2,0.,1.)*(-.22*smoothstep(.82,1.,fract(vF.y/.42)));
  } else if (kind > 6.5 && abs(kind-12.) > .5) {   // (seeds are rounded: interpolation errors would change the picks from frame to frame)
    if (abs(kind-9.) < .5) sd = floor(sd*1000.+.5)/1000.;   // things seen from nearby: porticoes and trimmings; sd is how much lamp light reaches them
    vec2 a = fwidth(vF)*.75+1e-4; vec3 warm = vec3(1.,.6,.28);
    if (kind < 7.5) { c *= .9+.18*vn(vF*vec2(.9,1.3)); gGlow += c*warm*sd*.42; }
    else if (kind < 8.5) { c = brick(c, vF, a)*(.86+.24*vn(vF*.7)); c *= mix(.78,1.,smoothstep(0.,.8,vF.y)); gGlow += c*warm*sd*.42; }
    else if (kind < 9.5) {                         // one bay of the inner wall: shop, house door, grated window or bare wall
      float w = vI.w, cx = (vF.x-.5)*w, y = vF.y, r = sd, far = smoothstep(.5,1.8,max(a.x*w,a.y)); vec2 q = vec2(a.x*w, a.y);
      float n = vn(vec2(vF.x*w*.9+r*40., y*.8)); c *= .88+.2*n; c *= mix(.7,1.,smoothstep(0.,.9,y+n*.4)); vec3 st = vec3(.62,.54,.42);
      c = mix(c, st*.8, band(y-.3,.3,a.y)*.55); c = mix(c, c*.72, band(y-.62,.025,a.y));
      float lamp = exp(-(cx*cx*.35+(y-3.1)*(y-3.1)*.3)); vec3 lit = vec3(0.);
      if (r < .5) {                                // shop window with a door on one side
        float k = fract(r*31.), hw = min(w*.5-.42, 1.45), o = k > .5 ? 1. : -1., fr = box2(vec2(cx,y-1.52),vec2(hw+.13,1.53),q); vec3 wood = k < .3 ? vec3(.10,.16,.13) : k < .6 ? vec3(.20,.09,.055) : k < .8 ? vec3(.13,.14,.16) : vec3(.33,.24,.15);
        c = mix(c, wood, fr); float dx = cx*o-(hw-.45), door = box2(vec2(dx,y-1.25),vec2(.4,1.2),q), pane = max(box2(vec2(cx*o+.47,y-1.62),vec2(hw-.55,1.02),q), door*step(.5,y)); pane = max(pane, box2(vec2(cx,y-2.8),vec2(hw-.04,.13),q));
        vec2 g = vec2(cx*o+.47,y); float room = smoothstep(.4,2.8,y); vec3 back = mix(vec3(.16,.11,.075),vec3(.30,.23,.16),room); // shelves and goods behind the glass
        float sh = band(fract(g.y/.55)-.5,.04,a.y*2.); vec2 id = floor(vec2(g.x/.17,g.y/.55)); float hgt = .25+.55*h21(id+r*70.); vec2 f = fract(vec2(g.x/.17,g.y/.55)); vec3 goods = .25+.5*vec3(h21(id+3.),h21(id+5.),h21(id+9.)); goods = mix(vec3(dot(goods,vec3(.33))), goods, .45)*vec3(1.1,.92,.72);
        float tiny = smoothstep(.03,.1,max(q.x,q.y)); float gd = (1.-tiny)*(1.-smoothstep(hgt-a.y/.55,hgt+a.y/.55,f.y))*band(f.x-.5,.38,max(.08,q.x/.17))*(1.-door)*step(g.y,2.4); if (fract(r*83.) < .55) { back = mix(back, goods*.62, gd*(1.-far)); back *= 1.-sh*.4; }
        else { vec2 m = vec2(fract(g.x/.62)-.5,y); float fig = max(band(m.x,.13,.02)*band(m.y-1.55,.38,.03), 1.-smoothstep(.09,.11,length(m-vec2(0.,2.08)))); fig = max(fig, band(m.x,.012,.01)*band(m.y-.9,.3,.02)); vec3 cl = mix(vec3(.55,.46,.36),vec3(.22,.24,.27),h21(vec2(id.x+floor(g.x/.62),r*50.))); back = mix(back, cl, fig*(1.-far)*(1.-door)*.85); }   // clothes on stands instead of shelves
        float refl = smoothstep(.0,.6,abs(fract((cx+y*.6)*.33+k)-.5)); back = mix(back, vec3(.34,.38,.42), .16*refl); c = mix(c, back, pane); c = mix(c, wood*.6, band(cx,hw,q.x)*band(y-2.62,.03,a.y));
        c *= 1.-.45*pane*(1.-smoothstep(.0,.2,2.64-y))*step(y,2.64); lit = (back*1.7+vec3(.07,.035,.01))*warm*pane*step(.22,fract(r*17.))*(.9+.4*room);
        float shutter = shopShutter(uHour, r), down = 1.-smoothstep(shutter*2.7-a.y, shutter*2.7+a.y, y); gGlass = pane*(1.-down); sfW *= 1.-fr; float slats = pulse(y/.095,.5,a.y/.095); c = mix(c, vec3(.34,.32,.28)*(.82+.24*slats), pane*down); lit *= 1.-down;
      } else if (r < .72) {                        // house door under a round light
        float hw = .72, hh = 2.45, d = y < hh ? abs(cx)-hw : length(vec2(cx,y-hh))-hw, aa = max(q.x,q.y); c = mix(c, st, (1.-smoothstep(.2-aa,.2+aa,d))); float o = 1.-smoothstep(-aa,aa,d);
        vec3 leaf = fract(r*53.) < .5 ? vec3(.17,.085,.045) : vec3(.07,.13,.10); vec2 pn = abs(fract(vec2(cx/.72+.5*0.,y/.8))-.5); leaf *= .75+.4*(1.-smoothstep(.34,.4,max(pn.x,pn.y))); leaf *= 1.-.7*band(cx,.012,q.x); leaf = mix(leaf, vec3(.6,.45,.18), box2(vec2(abs(cx)-.1,y-1.1),vec2(.03,.06),q));
        sfW *= 1.-o; if (y > hh) { leaf = vec3(.08,.085,.09); leaf = mix(leaf, vec3(.14,.12,.1), band(fract(atan(y-hh,cx)*2.55)-.5,.08,.05)); lit = vec3(1.,.7,.38)*.55*o; } c = mix(c, leaf, o); c *= 1.-.4*(1.-smoothstep(0.,.14,abs(d)))*o;
      } else if (r < .88) {                        // window behind an iron grate
        vec2 g = vec2(cx,y-1.95); c = mix(c, st, box2(g,vec2(.66,.86),q)); float o = box2(g,vec2(.5,.7),q); sfW *= 1.-o; vec3 gl = mix(vec3(.05,.055,.065),vec3(.13,.14,.16),smoothstep(-.7,.7,g.y)); float bars = max(band(fract(cx/.17)-.5,.07,q.x*6.),band(fract(y/.35)-.5,.04,q.y*3.)); lit = vec3(1.,.62,.3)*o*.4*(1.-bars)*step(.5,fract(r*61.)); c = mix(c, mix(gl,vec3(.03),bars*(1.-far)), o); c *= 1.-.5*o*smoothstep(.45,.7,g.y);
      } else c = mix(c, c*1.12, box2(vec2(cx,y-1.7),vec2(max(w*.5-.5,.1),.95),q)*.6);
      gGlow += c*warm*lamp*.5 + lit;
    } else if (kind < 10.5) { vec2 g = vF; float gr = vn(vec2(g.x*1.3,g.y*14.)); c *= .7+.45*gr; c *= 1.-.5*band(fract(g.y/.32)-.5,.06,a.y*3.); gGlow += c*warm*sd*.42; }
    else if (kind < 11.5) { c *= .86+.24*vn(vF*vec2(2.2,1.4))+.06*vn(vF*17.); c *= mix(.82,1.,smoothstep(0.,.5,vF.y)); gGlow += c*warm*sd*.45; }
    else if (kind < 13.5) { if (vF.y < .9 && fract(vF.x/.12) > max(.24, a.x/.09*1.15)) discard; }      // bars never get thinner than a pixel, so they close up with distance instead of flickering
    else if (kind < 14.5) c = mix(c, vec3(.86,.8,.68), pulse(vF.x/.34,.5,a.x/.25)*.85)*(.88+.12*vF.y);
    else if (kind > 15.5) { float w = clamp(1.3-a.y/.035,0.,1.); c *= 1.+w*(.55*smoothstep(.2,.8,fract(vF.y/.085))-.3); }      // the louvres of a shutter
    else { c = vec3(.95,.85,.62); gGlow += vec3(2.2,1.45,.7); }
  } else {
    H = floor(H*100.+.5)/100.; sd = floor(sd*1000.+.5)/1000.;      // exact again after interpolation, or floors and shops change from frame to frame
    vec2 p = vec2(vF.x*vI.w, vF.y); vec2 a = fwidth(p)*.75+1e-4; float far = smoothstep(.5,1.8,max(a.x,a.y));
    float dirt = vn(p*vec2(.35,.22)+sd*91.);
    // «Elevata»: how far a point moves along the wall for each metre it sits behind it, seen from here. Windows, shop
    // fronts and doors are read that much aside, so they have real depth that changes as one walks past
    vec2 off = vec2(0.);
    if (sfOn > .5) {
      vec3 p0 = dFdx(-vViewPosition), p1 = dFdy(-vViewPosition), N = normalize(vNormal), aa = cross(p1, N), bb = cross(N, p0); vec2 dx = dFdx(p), dy = dFdy(p);
      vec3 T = aa*dx.x + bb*dy.x, B = aa*dx.y + bb*dy.y, V = normalize(vViewPosition);
      off = vec2(dot(V, normalize(T + 1e-9)), dot(V, normalize(B + 1e-9))) / max(dot(V, N), .3) * (1. - smoothstep(30., 45., length(vViewPosition)));
    }
    if (kind > 2.5 && kind < 11.) {
      vec3 b = brick(c, p, a); bool br = kind > 3.5 || sd > .72; sfBrick = br; c = br ? b : c; c *= .84+.26*dirt; if (br) c *= .84+.32*vn(p*vec2(.55,2.6)+sd*17.)*(.6+.8*vn(p*.21));      // uneven old brick, visible from across a square too
      if (kind > 4.5) {                              // medieval tower: bare brick, a few small openings, putlog holes
        vec2 q = vec2((fract(vF.x)-.5)*vI.w, mod(p.y+sd*9.,11.)-5.5); float w = band(q.x,.32,a.x)*band(q.y,.7,a.y);
        vec2 k = (fract(p/vec2(1.9,1.6))-.5)*vec2(1.9,1.6); w = max(w*step(9.,p.y), box2(k, vec2(.09,.09), a)*.7*(1.-far));
        c = mix(c, vec3(.06,.05,.045), w);
      } else if (kind > 3.5) {
        float bay = 6.; vec2 q = vec2((fract(p.x/bay)-.5)*bay, p.y - H*.62);
        float wh = H*.16; float w = H > 9. ? band(q.x,.55,a.x)*band(q.y,wh,a.y) : 0.;
        c = mix(c, vec3(.05,.055,.07), w*.9); gGlow += vec3(1.,.55,.22)*w*.16;
      }
    } else {
      if (grand || oldBrick) { sfBrick = true; c = brick(c, p, a)*(.84+.32*vn(p*vec2(.55,2.6)+sd*17.)); }
      c *= .86+.22*dirt; c *= mix(.8,1.,smoothstep(0.,1.1,p.y+dirt*.5));
      float G = kind > 1.5 ? 5. : 3.9; bool arcade = kind > 1.5 && kind < 2.5; if (H < 7.) G = min(G, H-.5);
      float cx = (fract(vF.x)-.5)*vI.w, bay = floor(vF.x);
      float n = max(1.,floor((H-G-.5)/3.5+.002)), fh = (H-G-.5)/n;
      vec3 trim = mix(c*1.25, vec3(.74,.68,.58), .55);
      vec3 shut = oldBrick ? vec3(.23,.26,.21) : sd < .45 ? vec3(.075,.16,.105) : sd < .75 ? vec3(.17,.085,.05) : vec3(.25,.24,.21);
      if (p.y > G) {
        if (fh > 2.3) {
          float fl = floor((p.y-G)/fh), y = p.y-G-fl*fh; bool attic = fl > n-1.5 && n > 2.5;
          float wh = attic ? .55 : min(.95, fh*.29), yc = attic ? fh*.55 : .75+wh;
          float r = mod(bay*37.+floor(sd*1000.+.5)*17.+fl*101.+mod(bay*bay,29.)*11., 97.)/97.; vec2 q = vec2(cx, y-yc);      // whole numbers: lib/facade-detail.js hangs real shutters on the same windows
          c = mix(c, trim, box2(q, vec2(.68,wh+.14), a)*.85*(1.-far*.5));
          float w = box2(q, vec2(.5,wh), a); bool closed = r < .28 && !grand;
          vec2 qg = q - off*.16; vec3 glass = closed ? shut*(.8+.3*pulse(q.y/.12,.5,a.y/.09)) : mix(vec3(.045,.055,.07), vec3(.12,.14,.17), smoothstep(-wh,wh,qg.y));
          float frame = 0.;
          if (!closed) { vec2 bars = vec2(band(qg.x,.035,a.x), band(qg.y-wh*.2,.03,a.y)); frame = max(bars.x,bars.y); glass = mix(glass, vec3(.42,.38,.32), (bars.x+bars.y)*(1.-far)*.8); }
          if (sfOn > .5) glass = mix(c*.42, glass, box2(qg, vec2(.5,wh), a));      // the reveal of the opening
          c = mix(c, glass, w); if (!closed) gGlass = w; sfW *= 1.-w;
          c *= 1.-(1.-far)*w*(closed ? .25 : .55)*max(smoothstep(wh-.2,wh,q.y), smoothstep(.36,.5,q.x));      // the frame sits deep in the wall
          if (!attic) c *= 1.-.3*(1.-far)*box2(vec2(cx,y-.75+.2),vec2(.62,.06),a);      // shadow below the sill
          if (!attic) { float sh = box2(vec2(abs(cx)-.77,q.y), vec2(.25,wh), a); float sl = clamp(1.3-a.y/.03,0.,1.);
            c = mix(c, shut*(1.+sl*(.5*step(.5,fract(q.y/.09))-.25)), sh*(closed || grand ? 0. : 1.)); sfW *= 1.-sh*(closed || grand ? 0. : 1.); if (grand) c = mix(c, trim, band(cx,.05,a.x)*w*.9); }
          if (!closed && r > .66 && w > 0. && uNight > 0.) {      // a lit room: warm, the glazing bars dark against it; up close a curtain, a darker floor and the depth of the reveal
            vec3 tint = mix(vec3(1.,.42,.1), vec3(1.,.66,.33), fract(r*37.));      // no two flats alike, from across the square too:
            if (fract(r*57.) > .78) tint = vec3(1.,.34,.13);                         // here a red curtain drawn,
            // there one small lamp, here every light on
            float power = (.2+1.3*fract(r*91.))*${WINDOW_LIGHT}, detail = clamp(1.4-16.*max(a.x,a.y),0.,1.);
            float meanBar = .07+.93*.03/wh, light = 1.+.82*(meanBar-frame);      // the light the bars take away goes to the panes: the same total from near and far
            if (sfOn > .5) {
              float side = step(.5,fract(r*43.))*2.-1., curtain = smoothstep(.15,.43,side*q.x), back = clamp(q.y/wh,-1.,1.);
              float drape = .3+.6*fract(r*13.);
              light *= (1.-drape*curtain-.12*back)/(1.-.21*drape);
              float reveal = box2(qg,vec2(.5,wh),a), area = max(0.,1.-abs(off.x)*.16)*max(0.,1.-abs(off.y)*.08/wh);
              light *= mix(.45,1.,reveal)/mix(.45,1.,area);
            }
            gGlow += tint*w*power*mix(1.,light,detail);
          }
          c = mix(c, trim, band(y,.07,a.y)*.5*(1.-far));
        }
      } else if (arcade) {                       // portico seen from afar: painted round arches
        float hw = vI.w*.5-.32, sp = 2.7; float d = p.y < sp ? abs(cx)-hw : length(vec2(cx,p.y-sp))-hw;
        float aa = max(a.x,a.y), arch = 1.-smoothstep(-aa,aa,d), ring = 1.-smoothstep(.17-aa,.17+aa,d);
        c = mix(c, trim, ring); c = mix(c, trim*.75, band(p.y-sp,.09,a.y)*(1.-arch));
        vec3 deep = mix(vec3(.16,.10,.065), vec3(.055,.04,.035), smoothstep(.2,3.8,p.y));
        float door = box2(vec2(cx, p.y-1.2), vec2(hw*.55,1.25), a); deep = mix(deep, vec3(.035,.03,.03), door*.8);
        c = mix(c, deep, arch); sfW *= 1.-arch; gGlow += vec3(1.,.56,.24)*arch*(.32+.3*smoothstep(0.,3.6,p.y))*(1.-door*.4);
      } else {                                       // ground floor: shops and doors
        float r = mod(bay*37.+floor(sd*1000.+.5)*17.+mod(bay*bay,29.)*11., 97.)/97.; vec2 q = vec2(cx, p.y-1.3); bool shop = r > .45; float hw = shop ? min(1.05,vI.w*.36) : .62;
        c = mix(c, trim, box2(q, vec2(hw+.16,1.46), a)*.9);
        float w = box2(q, vec2(hw,1.3), a);
        vec3 door = shop ? vec3(.06,.065,.07) : shut*1.1*(.8+.3*smoothstep(.06-a.x,.06+a.x,abs(cx)));
        float ix = cx - off.x*.55, iy = p.y - off.y*.55;
        if (shop) { float room = smoothstep(-1.,1.2,iy-1.3); vec2 id = floor(vec2(ix/.19,iy/.5)), f = fract(vec2(ix/.19,iy/.5)); vec3 goods = .12+.3*vec3(h21(id+3.),h21(id+5.),h21(id+9.)); goods = mix(vec3(dot(goods,vec3(.33))), goods, .4)*vec3(1.1,.92,.72); door = mix(vec3(.05,.055,.06),vec3(.15,.14,.13),room); float look = fract(r*83.+sd*31.), tiny = smoothstep(.03,.1,max(a.x,a.y));
          if (look < .35) door = mix(door, goods, (1.-smoothstep(-a.y*2.,a.y*2.,f.y-.2-.5*h21(id+r*70.)))*band(f.x-.5,.36,max(.1,a.x/.19))*(1.-tiny)*.7*(1.-smoothstep(2.3-a.y,2.3+a.y,iy)));      // shelves
          else if (look < .6) { vec2 m = vec2(fract(ix/.6)-.5, iy); float ma = max(.02,max(a.x,a.y)), fig = max(band(m.x,.13,ma)*band(m.y-1.55,.38,ma), 1.-smoothstep(.1-ma,.1+ma,length(m-vec2(0.,2.08)))); door = mix(door, vec3(.4,.35,.28), fig*(1.-smoothstep(.1,.35,ma))*.8); }      // clothes
          else if (look < .8) { door = mix(door, vec3(.36,.30,.22), smoothstep(1.45-a.y,1.45+a.y,iy)*(.75+.25*pulse(iy/.07,.5,a.y/.05))*.8); }      // blind half down
          else { door = mix(door, vec3(.30,.26,.20)*(.7+.6*h21(id*3.)), box2(vec2(ix+hw*.3,iy-1.5),vec2(hw*.38,.55),a)); door += vec3(.05,.055,.06)*pulse((ix+iy*.6)*.8,.5,(a.x+a.y)*.9); }      // poster and reflections
          if (sfOn > .5) { float side = smoothstep(hw-.03, hw+.03, abs(ix)), ceil_ = smoothstep(2.45, 2.62, iy), floor_ = 1.-smoothstep(.12, .3, iy);      // the walls, ceiling and floor of the window
            door = mix(door, vec3(.10,.085,.07), side*.85); door = mix(door, vec3(.05,.045,.04), ceil_); door = mix(door, vec3(.20,.16,.12), floor_*(1.-side));
            door += vec3(.16,.13,.09)*smoothstep(.5,0.,abs(iy-2.38))*(1.-side)*(1.-ceil_); }      // the light over the goods
          door = mix(door, vec3(.12,.09,.06), max(band(abs(cx)-hw+.05,.05,a.x),max(band(cx-hw*.3,.035,a.x),band(p.y-.32,.3,a.y)))*(1.-far)); door *= 1.-.5*smoothstep(1.,1.3,q.y); }
        else { vec2 qd = vec2(cx, p.y) - off*.14, pn = abs(fract(vec2(qd.x/.62,qd.y/.75))-.5); door *= .8+.35*(1.-smoothstep(.34,.4,max(pn.x,pn.y))); if (sfOn > .5) door = mix(trim*.4, door, box2(qd - vec2(0.,1.3), vec2(hw,1.3), a)); }
        float cover = shop ? 1.-smoothstep(shopShutter(uHour, r)*2.6-a.y, shopShutter(uHour, r)*2.6+a.y, p.y) : 0.;
        door = mix(door, vec3(.34,.32,.28)*(.82+.24*pulse(p.y/.095,.5,a.y/.095)), cover);
        c = mix(c, door, w); sfW *= 1.-w; if (shop) gGlass = w*(1.-cover); if (shop && r > .6) gGlow += (door*1.9+vec3(.16,.085,.03))*vec3(1.,.72,.42)*w*(1.-cover)*(.75+.45*smoothstep(-1.,1.2,q.y));
      }
      c = mix(c, trim, smoothstep(H-.42-a.y,H-.42+a.y,p.y)*.8);
      c *= 1.-.35*band(p.y-(H-.5),.08,a.y);
    }
  }
  diffuseColor.rgb = surfaceOf(c, kind, sd);
}`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow * uNight;');
    surfaced(s);
  };
  return openable(m);
}

// Paving under porticoes: painted at y = 0 over the streets, without depth, like all other ground
export function pavingMaterial(uniforms) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true }); m.depthWrite = false;
  m.onBeforeCompile = s => {
    s.uniforms.uNight = uniforms.uNight;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInfo; varying vec2 vF; varying vec4 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = position.xz; vI = aInfo;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uNight; varying vec2 vF; varying vec4 vI; vec3 gGlow;
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ float k = floor(vI.y+.5); vec2 p = mat2(.978,-.206,.206,.978)*vF; vec2 w = fwidth(p); float fade = clamp(1.3-max(w.x,w.y)*7.,0.,1.), sp = vn(p*46.); vec3 c;
  vec2 sz = k > 22.5 ? vec2(.24,.16) : k > 21.5 ? vec2(.62,.62) : k > 20.5 ? vec2(1.1,.55) : vec2(2.4,2.4); float row = floor(p.y/sz.y); vec2 q = vec2(p.x/sz.x+(k > 20.5 && abs(k-22.) > .5 ? .5*mod(row,2.) : 0.), p.y/sz.y), f = abs(fract(q)-.5); vec2 id = floor(q);
  float j = max(smoothstep(.5-.012/sz.x-w.x/sz.x,.5,f.x), smoothstep(.5-.012/sz.y-w.y/sz.y,.5,f.y));
  if (k < 20.5) { c = mix(vec3(.40,.30,.23), vec3(.52,.42,.33), sp*fade+.5*(1.-fade)); c = mix(c, vec3(.30,.16,.12), smoothstep(.40,.42,max(f.x,f.y))*(1.-smoothstep(.45,.47,max(f.x,f.y)))*.7); }   // terrazzo with a red border
  else if (k < 21.5) c = vec3(.40,.35,.295)*(.85+.3*h21(id)*fade)*(.93+.14*sp*fade);
  else if (k < 22.5) c = mix(vec3(.45,.36,.28), vec3(.27,.17,.13), mod(id.x+id.y,2.)*.75)*(.93+.14*sp*fade);
  else c = vec3(.29,.255,.215)*(.8+.4*h21(id)*fade);
  c *= 1.-j*.32*fade; c *= .82+.22*vn(vF*.5);
  float bevel = j*(2.-j);
  if (sfOn > .5) {      // the floors of the porticoes: stone and terrazzo worn smooth by feet
    c *= sfPut(${SF.STONE}., p/1.7, dFdx(p)/1.7, dFdy(p)/1.7, .45, .25, 0.); sfRough *= .6; sfBump = -(.003*j + .001*bevel)*fade; }
  diffuseColor.rgb = c*.8; gGlow = c*vec3(1.,.6,.28)*vI.z*.6; }`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += gGlow*uNight;');
    surfaced(s);
  };
  return m;
}
