// Bends the rest-pose body in the vertex shader. One float texture holds a row per person (layout: ROW), so any number of
// meshes (outfit x level of detail) share a single small upload per frame. Lengths are in body units (1.75 m person).
import * as THREE from 'three';
export const W = 15;                                 // texels per person
export const ROW = { x: 0, y: 1, z: 2, yaw: 3, phase: 4, walk: 5, stride: 6, scale: 7, build: 8, head: 9, run: 10, fade: 11, skin: 12, hair: 13, top: 14, bottom: 15, shoe: 16, accent: 17, bag: 18, flags: 19,
  // from here on: the pose, blended on the CPU
  pitch: 20, roll: 21, twist: 22, drop: 23, nod: 24, turn: 25, tip: 26, tilt: 27, aLp: 28, aLo: 29, aLt: 30, aLe: 31, aRp: 32, aRo: 33, aRt: 34, aRe: 35, lLp: 36, lLo: 37, lLk: 38, lLf: 39, lRp: 40, lRo: 41, lRk: 42, lRf: 43, hLt: 44, hRt: 45, swL: 46, swR: 47, side: 48, shift: 49, belly: 50, style: 51,
  ground: 52, slopeX: 53, slopeZ: 54, floor: 55,
  lLt: 56, lRt: 57, shrug: 58, blood: 59 };                // blood: how stained, 0..1                              // thigh turned about its own length (only when thrown or getting up)              // height and slope under the person, only used to sort the shadow

const SKIN = `
uniform sampler2D tP; uniform vec2 uJ; attribute float iId; attribute vec4 aB;
#ifdef AVATAR
attribute vec2 aUv; uniform vec3 uLum; varying vec2 vUvA; varying vec4 vT; varying float vChk;
uniform vec4 uMouth;                                   // who is talking (row), how far the jaw is turned, its hinge (y, z)
#endif
varying vec3 vCol, vR; flat varying ivec4 vI; varying float vFade, vCut; flat varying float vBlood;
vec4 R[15]; vec3 gOrigin; vec3 gP, gN, gRest; float gHip, gPelY, gPelX, gPelT; vec4 gLL, gLR; vec4 gAL, gAR; vec3 gTor, gHead; bool gHide;
vec3 rX(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(p.x, c*p.y-s*p.z, s*p.y+c*p.z); }
vec3 rY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, c*p.z-s*p.x); }
vec3 rZ(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x-s*p.y, s*p.x+c*p.y, p.z); }
vec3 unpack(float f){ vec3 c = vec3(floor(f/65536.), floor(mod(f,65536.)/256.), mod(f,256.))/255.; return c*c*(c*.305+.683)+c*.012; }
// One leg of the walk: u = place in the cycle (0 = heel touches the ground), C = distance covered per cycle.
// While the foot is down it moves back at exactly walking speed, so it stays put on the pavement.
vec4 gait(float u, float C, float run, float hipY){
  float st = mix(.61,.36,run), A = C*st*.5, k = clamp(C/1.2,0.,1.3), off = -(.075+.03*run)*k, f, lift = 0., th, toe = mix(.95,1.0,run)*k, strike = mix(.32,.05,run)*k;
  if (u < st) { float t = u/st; f = A-C*u; th = strike*(1.-smoothstep(0.,.17,t)) - toe*smoothstep(.55,1.,t)*(.35+.65*smoothstep(.7,1.,t)); }
  else { float t = (u-st)/(1.-st), t2 = t*t, t3 = t2*t, m = -C*(1.-st); f = A*(-4.*t3+6.*t2-1.) + m*(2.*t3-3.*t2+t);
    lift = (mix(.035,.15,run)*k+.012)*sin(3.14159*pow(t,.8)); th = mix(-toe, strike, smoothstep(0.,.8,t)); }
  f += off; float c = cos(th), s = sin(th); vec2 an;                     // ankle: forward, up; the foot pivots on the ball or the heel
  if (th < 0.) an = vec2(f+.11-.11*c-.085*s, lift+.085*c-.11*s); else an = vec2(f-.05+.05*c-.085*s, lift+.085*c+.05*s);
  float D = hipY-an.y, d2 = min(D*D+an.x*an.x, .6638), d = sqrt(d2), l1 = .41, l2 = .405;
  float th1 = atan(an.x, D) + acos(clamp((l1*l1+d2-l2*l2)/(2.*l1*d),-1.,1.)), kn = 3.14159-acos(clamp((l1*l1+l2*l2-d2)/(2.*l1*l2),-1.,1.));
  return vec4(th1, 0., kn, th-(th1-kn)); }
void setup(int id){
  for (int i=0;i<15;i++) R[i] = texelFetch(tP, ivec2(i,id), 0);
  float ph = R[1].x, amp = R[1].y, C = R[1].z < 0. ? .6 : R[1].z, run = R[2].z, k = clamp(C/1.2,0.,1.3)*amp, w = 6.28318*ph;
  float bob = mix(-.034*(.5+.5*cos(2.*w-.35)), -.045-.035*cos(2.*w-2.4), run)*k;
  gPelY = bob-R[5].w; gPelT = -.13*cos(w)*k; gPelX = R[12].y - sin(w-.1)*.018*k*(1.-run);
  float hy = .90+bob; vec4 a = gait(fract(ph),C,run,hy), b = gait(fract(ph+.5),C,run,hy);
  gLL = mix(vec4(R[9].xyz, R[9].w), a, amp); gLR = mix(R[10], b, amp);
  gLL.y += (.012+ R[12].y*1.15)*1.; gLR.y += .012- R[12].y*1.15;
  float sw = mix(.42,.75,run)*k, cL = cos(w+3.3), cR = cos(w+.16);        // arms swing against the leg of the same side
  gAL = R[7]; gAL.x += R[11].z*(sw*cL-.02+.06*run); gAL.w += R[11].z*(.10+.16*max(0.,cL))*k; gAL.w = mix(gAL.w, max(gAL.w,1.5), run*R[11].z); gAL.z -= run*.35*R[11].z;
  gAR = R[8]; gAR.x += R[11].w*(sw*cR-.02+.06*run); gAR.w += R[11].w*(.10+.16*max(0.,cR))*k; gAR.w = mix(gAR.w, max(gAR.w,1.5), run*R[11].w); gAR.z += run*.35*R[11].w;
  gTor = R[5].xyz + vec3((.03+.13*run)*k + .012*cos(2.*w)*k, sin(w-.1)*.022*k, .12*cos(w)*k);
  gHead = R[6].xyz - vec3((.03+.10*run)*k, sin(w-.1)*.018*k, .10*cos(w)*k); }
vec3 torso(vec3 p, float w){ vec3 o = vec3(0.,1.04,.0)*w; p = rZ(rX(rY(p-o,gTor.z),-gTor.x),gTor.y)+o; return p; }
// the trunk itself does not turn as one block: the bend and the twist grow from the waist up to the chest
vec3 spineBend(vec3 p, float w){ float k = smoothstep(.97,1.34,gRest.y); vec3 o = vec3(0.,1.04,.0)*w; return rZ(rX(rY(p-o,gTor.z*k),-gTor.x*k),gTor.y*k)+o; }
vec3 pelvis(vec3 p, float w){ vec3 o = vec3(0.,.95,0.)*w; p = rZ(rY(p-o,gPelT), 0.)+o; return p; }
vec3 bone(int b, vec3 p, float w){
  if (b == 0) p = pelvis(p,w);
  else if (b == 1) { p.y += R[14].z*.035*w*smoothstep(.07,.17,abs(gRest.x))*smoothstep(1.28,1.43,gRest.y); p = spineBend(p,w); }
  else if (b == 2) { vec3 o = vec3(0.,1.515,.012)*w; p = p-o; if (w > .5) p *= R[2].y; p = rZ(rY(rX(p,-gHead.x),gHead.y),gHead.z)+o; p = torso(p,w); }
  else if (b < 9) { bool L = b < 6; float s = L?-1.:1.; vec4 a = L?gAL:gAR; float X = s*uJ.x*R[2].x; int k = L?b-3:b-6;
    if (k > 0) { vec3 e = vec3(X,1.115,0.)*w; p -= e; if (k == 2) { vec3 h = vec3(0.,-.235,0.)*w; } float t = L?R[11].x:R[11].y; float tw = t*(k==2?1.:.5); p = rX(rY(p,tw),a.w)+e; }
    vec3 o = vec3(X,1.415,0.)*w; p = rX(rZ(rY(p-o,a.z),s*a.y),a.x)+o + vec3(0.,.035,-.03)*R[14].z*w; p = torso(p,w); }
  else { bool L = b < 12; float s = L?-1.:1.; vec4 a = L?gLL:gLR; vec3 h = vec3(s*uJ.y*R[2].x,.90,0.)*w; int k = L?b-9:b-12;
    if (k == 2) { vec3 o = vec3(h.x,.085*w,0.); p = rX(p-o,a.w)+o; }
    if (k > 0) { vec3 o = vec3(h.x,.49*w,0.); p = rX(p-o,-a.z)+o; }
    float lt = L?R[14].x:R[14].y; if (lt != 0.) { vec3 t = vec3(h.x,0.,0.); p = rY(p-t, lt)+t; }
    p = rZ(rX(p-h,a.x),s*a.y) + pelvis(h,w); }
  return p; }
void person(vec3 pos, vec3 nor){
  int id = int(iId+.5); setup(id); gOrigin = R[0].xyz;   // gOrigin: where this person stands (local to the mesh), for anyone who needs one height per person
  int code = int(aB.w+.5), col = code&15, part = code>>4, fl = int(R[4].w+.5);
  gHide = part >= 16 ? (part-16) != ((fl>>12)&7) : part == 13 ? (fl&262144) == 0 : part > 0 ? (fl&(1<<(part-1))) == 0 : false;
  if (part == 0 && col == 1) gHide = false; int b0 = int(aB.x+.5), b1 = int(aB.y+.5); gRest = pos;
  if (part >= 16 && (fl&48) != 0 && pos.y > 1.70) pos.xz *= .93; if (part >= 16 && (fl&2048) != 0 && pos.y > 1.57) { pos.xz *= .82; pos.y = min(pos.y, 1.74); }                     // hair is pressed flat under a hat
#ifdef AVATAR
  // the lower face of who is talking turns about the jaw's hinge (the fraction of aB.w says how much of it each vertex takes)
  if (uMouth.y > 0. && id == int(uMouth.x)) { float j = (aB.w - float(code))/.45; if (j > .01) { vec3 o = vec3(0., uMouth.z, uMouth.w); pos = rX(pos-o, -uMouth.y*j)+o; nor = rX(nor, -uMouth.y*j); } }
#endif
  if (b0 != 2) { pos.xz *= R[2].x; pos.z -= R[12].z*.11*exp(-pow((pos.y-1.10)/.13,2.))*step(pos.z,0.)*step(b0<2?0.:1.,0.); }
  // A severed limb (lib/limbs.js: the stride, written negative, says which): what lies beyond the cut is drawn into the
  // middle of it, so the stump closes by itself. With 32 added it is the other way round: the piece alone.
  float bw = aB.z; vCut = 0.; int cut = R[1].z < -.5 ? int(.5-R[1].z) : 0;
  if (cut > 0) {
    int limb = part == 2 ? 2 : part >= 16 || b0 == 2 ? 1 : b0 >= 3 && b0 < 6 ? 2 : b0 >= 6 && b0 < 9 ? 4 : b0 >= 9 && b0 < 12 ? 8 : b0 >= 12 ? 16 : 0;
    bool beyond = limb == 1 || ((limb == 2 || limb == 4) && gRest.y < 1.22) || (limb >= 8 && gRest.y < .62), piece = cut >= 32;
    int gone = cut & 31; bool mine = beyond && (gone & limb) != 0;
    if (piece ? !mine : mine) {
      int at = piece ? gone : limb; float s = (at == 2 || at == 8) ? -1. : 1.;
      if (at == 1) { pos = vec3(0.,1.50,.012); b0 = piece ? 2 : 1; }
      else if (at < 8) { pos = vec3(s*uJ.x*R[2].x, 1.22, 0.); b0 = at == 2 ? 3 : 6; }
      else { pos = vec3(s*uJ.y*R[2].x, .62, 0.); b0 = at == 8 ? 9 : 12; }
      b1 = b0; vCut = 1.; gRest = pos;
    }
  }
  gP = bone(b0,pos,1.); gN = bone(b0,nor,0.);
  if (b1 != b0 && bw > .001) { gP = mix(gP, bone(b1,pos,1.), bw); gN = mix(gN, bone(b1,nor,0.), bw); }
  if (part == 2 && vCut == 0.) { vec3 h = vec3(-uJ.x*R[2].x,.80,0.); gP = bone(5,h,1.)+pos-h; gN = nor; }        // a shopping bag hangs straight down whatever the arm does
  // whole body: sway, height, tilt (falling and lying), size, direction
  vec3 o = vec3(0.,.95,0.); gP.x += gPelX; gP = rZ(rX(gP-o,-R[6].w),R[12].x)+o; gN = rZ(rX(gN,-R[6].w),R[12].x); gP.y += gPelY;
  gP = rY(gP*R[1].w, R[0].w) + R[0].xyz; gN = normalize(rY(gN,R[0].w)); if (gHide) gP = vec3(R[0].x,-5.,R[0].z);
  vR = pos; vFade = R[2].w; vBlood = R[14].w; int st = int(R[12].w+.5); vI = ivec4(col, b0, fl, st);
  vCol = col==0?unpack(R[3].x):col==1?unpack(R[3].y):col==2?unpack(R[3].z):col==3?unpack(R[3].w):col==4?unpack(R[4].x):col==5?unpack(R[4].y):col==6?unpack(R[4].z):col==7?vec3(.012,.012,.015):col==8?vec3(.85,.25,.03):col==10?vec3(.02,.024,.03):vec3(.4);
#ifdef AVATAR
  // a texture is its own colours; some people get other clothes (bit 19) and the grey-haired grey hair: the region's
  // colour over the folds of the texture. Weight positive for cloth, negative for hair (skin is told apart per pixel).
  vUvA = aUv; vT = vec4(0.); vChk = col==2 ? 1. : 0.;
  if (aUv.x >= 0.) { float k = col==1 ? float((fl>>16)&1) : (col==2||col==3) ? float((fl>>19)&1) : 0.; if (k > 0.) vT = vec4(vCol/(col==1?uLum.x:col==2?uLum.y:uLum.z), col==1?-1.:1.); }
#endif
}
`;
// blood on skin and clothes: blotches fixed to the body (rest pose), more of them the worse one is hurt, mostly high up
const STAIN = `
flat varying float vBlood; varying float vCut;
vec3 stumped(vec3 c){ return mix(c, vec3(.07,.002,.002), smoothstep(0.,.4,vCut)); }      // the flesh of a stump
float bh(vec3 p){ p = fract(p*.1031); p += dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float bv(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(bh(i),bh(i+vec3(1,0,0)),f.x),mix(bh(i+vec3(0,1,0)),bh(i+vec3(1,1,0)),f.x),f.y),mix(mix(bh(i+vec3(0,0,1)),bh(i+vec3(1,0,1)),f.x),mix(bh(i+vec3(0,1,1)),bh(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 stain(vec3 c, vec3 p){
  float n = bv(p*9.)*.6 + bv(p*27.+5.)*.3 + bv(p*70.)*.1 + .09*smoothstep(.8,1.4,p.y), at = .81-.19*vBlood;
  return mix(c, vec3(.07,.001,.001)+c*.07, .93*smoothstep(at, at+.04, n)); }
`;
const PAINT = `
varying vec3 vCol, vR; flat varying ivec4 vI; varying float vFade; uniform vec3 uHairDummy;
float ph(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)*7.); p += dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float pn(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(ph(i),ph(i+vec3(1,0,0)),f.x),mix(ph(i+vec3(0,1,0)),ph(i+vec3(1,1,0)),f.x),f.y),mix(mix(ph(i+vec3(0,0,1)),ph(i+vec3(1,0,1)),f.x),mix(ph(i+vec3(0,1,1)),ph(i+vec3(1,1,1)),f.x),f.y),f.z); }
float el(vec2 p, vec2 r, float a){ return 1.-smoothstep(1.-a,1.+a,length(p/r)); }
`;
// the avatars of lib/people-avatars.js: their texture, except for what they carry (uv < 0, painted like everybody's)
const AVATAR_MAIN = `
if (vFade < .995 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) >= vFade) discard;
{ vec3 c = vCol; int id = vI.x, bn = vI.y;
  if (vUvA.x >= 0.) { vec4 t = texture2D(tA, vUvA); if (t.a < .4 && vCut < .02) discard; c = t.rgb;
    float k = min(abs(vT.a), 1.);
    if (k > .01) { float l = dot(c, vec3(.2126,.7152,.0722)); k *= mix(1., smoothstep(.03,.07,distance(c.rg/(c.r+c.g+c.b+1e-4), uChroma)), clamp(vChk,0.,1.));
      // cloth takes the person's colour over the folds of the texture; grey hair is the texture's own, washed out
      if (vT.a > 0.) c = mix(c, vT.rgb/max(vT.a,1e-3)*min(l, .8), k*.85); else c = mix(c, vec3(l*1.7+.015), k*.7); } }
  else if (id == 7 && bn == 2 && (vI.z&131072)==0 && vR.z < -.06) { if (length((vec2(vR.x, vR.y-uEye)-vec2(sign(vR.x)*.032,1.647))/vec2(.0185,.0135)) < 1.) discard; c = vec3(.03,.02,.015); }
  if (vBlood > 0.) c = stain(c, vR);
  diffuseColor.rgb = stumped(c); }
`;
const PAINT_MAIN = `
if (vFade < .995 && fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))) >= vFade) discard;
{ vec3 c = vCol, p = vR; int id = vI.x, bn = vI.y, st = vI.w&15, pat = (vI.w>>4)&7; bool woman = (st > 3 && st < 9) || st == 11; float ax = abs(p.x), px = length(fwidth(p));
  float shade = 1.;
#ifdef DETAIL
  if (id == 0 && bn == 2) {                               // face, painted in rest-pose coordinates
    float a = clamp(px*30.,.12,1.); float front = smoothstep(-.045,-.07,p.z); vec2 e = vec2(ax-.0315, p.y-1.6495);
    c = mix(c, c*vec3(1.10,.82,.78), (.40*el(vec2(ax-.043,p.y-1.605),vec2(.02,.018),.8) + .30*el(vec2(p.x,p.y-1.61),vec2(.011,.011),.8))*front);
    c *= 1.-.22*el(e-vec2(0.,.003),vec2(.024,.015),.7)*front;                           // shadow of the socket
    c *= 1.-.30*el(vec2(p.x,p.y-1.600),vec2(.013,.0035),.6)*front;
    float lid = e.y+e.x*e.x*18.; float w = el(vec2(e.x,e.y*(e.y>0.?1.:1.25)),woman?vec2(.0143,.0076):vec2(.0135,.0068),a)*front;
    vec3 iris = (vI.z&32768)!=0 ? vec3(.05,.10,.13) : vec3(.045,.022,.012); float ir = el(e,vec2(.0062),a);
    c = mix(c, mix(vec3(.62,.58,.54), iris*(.6+.6*el(e+vec2(0.,.002),vec2(.004),.6)), ir), w); c = mix(c, vec3(.008), el(e,vec2(.0028),a)*w); c += vec3(.55)*el(vec2(p.x-sign(p.x)*.0315+.002,e.y-.0022),vec2(.0013),a)*w;
    c = mix(c, vec3(.02,.012,.01), el(vec2(e.x,e.y-.0066+e.x*e.x*16.),vec2(.0155,woman?.0024:.0014),a)*front*.9);
    vec3 hr = vec3(.03,.018,.012); hr = mix(hr, vec3(.35), float((vI.z>>16)&1)); 
    c = mix(c, hr, el(vec2(ax-.032,p.y-(woman?1.6735:1.6715)+(ax-.030)*(ax-.030)*(woman?9.:6.)),vec2(.0185,woman?.0026:.0042),max(a,.35))*front*.8);
    float mw = woman?.0205:.024; float my = p.y-1.5842; c = mix(c, woman?c*vec3(1.0,.42,.42):c*vec3(.92,.62,.58), el(vec2(p.x,my-(abs(p.x)<.006?-.0006:.0)),vec2(mw,woman?.0088:.0070),max(a,.25))*front*.85);
    c *= 1.-.65*el(vec2(p.x,my+p.x*p.x*-5.),vec2(mw*.98,.0012),max(a,.3))*front;
    if ((vI.z&1024)!=0) { float b = smoothstep(1.618,1.600,p.y+smoothstep(.03,.06,ax)*-.03)*smoothstep(.02,-.03,p.z)*(1.-.0*ax); b *= 1.-el(vec2(p.x,my),vec2(.021,.0065),.3); c = mix(c, hr*1.3, b*(.72+.25*pn(p*900.))); }
    shade *= mix(.62,1.,smoothstep(1.522,1.555,p.y+max(0.,-p.z-.05)*.25));
  } else if (id == 0) { if (bn == 1) shade *= mix(1.,.72,smoothstep(1.50,1.54,p.y)); if (bn==5||bn==8) { float f = smoothstep(.80,.775,p.y)*smoothstep(.0,.25,1.-px*90.); shade *= 1.-.45*f*smoothstep(.62,.9,abs(fract(p.z/.0185+.1)-.5)*2.); } }
  if (id == 1) { float s = pn(vec3(atan(p.x,p.z)*26., p.y*14., 1.))*.6+pn(vec3(atan(p.x,p.z)*60.,p.y*20.,4.))*.4; shade *= mix(1.,.62+.75*s,clamp(1.3-px*25.,.25,1.)); }
#endif
  if (id == 2 || id == 3) {                                // cloth: soft folds, denim, prints, openings, belts
    float f = pn(p*vec3(9.,16.,9.)+float(vI.z&255))*.6+pn(p*vec3(26.,34.,26.))*.4; shade *= .84+.32*f;
    float crease = exp(-pow((p.y-(id==3?.47:1.12))/.05,2.))*(id==3||bn>=3?1.:.35); shade *= 1.-crease*.20*smoothstep(.45,.9,pn(vec3(p.x*14.+p.z*22.,p.y*75.+p.z*20.,float(vI.z&63))));
    if (id == 3 && st != 7) { shade *= mix(.80,1.,smoothstep(.0,.04,ax)); shade *= 1.-.30*(1.-smoothstep(.0,.006,abs(p.y-.988)));
      if (pat < 4) { if (px < .015) c *= .93+.14*pn(p*vec3(180.,60.,180.)); c = mix(c, c*1.45+.012, .45*smoothstep(.0,-.05,p.z)*smoothstep(.85,.68,p.y)*smoothstep(.36,.5,p.y)); }
      if (p.y > .985) c = mix(c, vec3(.03,.018,.012), .85); }
    if (id == 2 && bn < 2) { bool fr = p.z < 0.;
      if (st==1||st==5||st==8) { float w = st==8 ? .012+.05*smoothstep(1.25,1.45,p.y) : (pat>4 ? .004+.045*smoothstep(1.33,1.46,p.y) : .030+.045*smoothstep(1.15,1.46,p.y)); float e = ax-w;
        if (fr && p.y > .80) { vec3 in1 = vI.z%5==1?vec3(.62,.60,.56):vCol.bgr*.35+.02; c = mix(in1, c, smoothstep(-.002,.002,e)); shade *= 1.-.5*exp(-pow(e/.007,2.)); }
        if (st==8) { float b = 1.-smoothstep(.016,.02,abs(p.y-1.045)); c = mix(c, c*.35, b); }
        if (fr && st!=8) shade *= 1.-.45*(1.-smoothstep(.001,.004,abs(p.y-1.0+ (ax-.1)*.5)))*step(.075,ax)*step(ax,.13); }
      if (st==2) { if (fr) { shade *= 1.-.35*exp(-pow((p.x-.012)/.003,2.)); c = mix(c, vec3(.55), el(vec2(p.x,mod(p.y,.085)-.04),vec2(.005),.3)); } }
      if (st==0||st==3||st==4||st==7) { if (pat==3 && fr) { float l = el(p.xy-vec2(0.,1.27),vec2(.07,.055),.1); l *= step(.42,pn(vec3(p.xy*55.,3.))); c = mix(c, mix(vec3(.6),vec3(.05),step(.2,dot(vCol,vec3(.33)))), l*.8); } }
      if (st==6) shade *= 1.-.25*exp(-pow((p.y-1.055)/.008,2.)); }
    if (id == 2 && (st==0||st==3||st==4||st==7) && pat==1) c = mix(c, vec3(.60,.58,.54), smoothstep(.45,.55,abs(fract(p.y/.055)-.5)*2.)*.9);
    if (id == 2 && st==2 && pat==2) { vec2 q = abs(fract(p.xy*vec2(11.,11.))-.5)*2.; c = mix(c, c*.35, (step(.55,q.x)+step(.55,q.y))*.42); c = mix(c, vec3(.55), .5*step(.93,max(q.x,q.y))); }
    if ((st==6||(st==7&&id==3)) && pat>1 && pat<6) { vec2 q = vec2(p.x+p.z,p.y)*24.; vec3 i = vec3(floor(q),3.); float r = ph(i+7.); float d = length(fract(q)-.5-.2*(r-.5)); c = mix(c, r>.5?vec3(.62,.55,.45):c*.45+vec3(.12,.03,.03), step(.35,r)*(1.-smoothstep(.20,.26,d))*.85); }
    if (bn >= 9 || id == 3) shade *= mix(.86,1.,smoothstep(.0,.075,ax)); if (bn >= 3 && bn < 9) shade *= mix(.82,1.,smoothstep(1.46,1.30,p.y)); }
  if (id == 4) { float sole = 1.-smoothstep(.017,.021,p.y); c = mix(c, (vI.z&64)!=0||pat>3 ? vec3(.03,.025,.02) : vec3(.62,.60,.56), sole);
#ifdef DETAIL
    c = mix(c, vec3(.65), step(.5,fract(p.z*62.))*step(-.10,p.z)*step(p.z,-.03)*(1.-smoothstep(.012,.016,abs(ax-.096)))*step(.055,p.y)*(pat>3?0.:.8));
#endif
  }
  if (id == 7 && bn == 2 && (vI.z&131072)==0 && p.z < -.075) { if (length((p.xy-vec2(sign(p.x)*.032,1.647))/vec2(.0185,.0135)) < 1.) discard; c = vec3(.03,.02,.015); }     // spectacles; without this bit cut they are sunglasses
  if (id == 6) { shade *= .85+.3*pn(p*30.); shade *= 1.-.4*(1.-smoothstep(.002,.005,abs(p.y-1.31)))*step(.12,p.z); }
  if (vBlood > 0.) c = stain(c, p);
  diffuseColor.rgb = stumped(c*shade); }
`;
export function peopleMaterials(uniforms, max) {
  const data = new Float32Array(W * max * 4), tex = new THREE.DataTexture(data, W, max, THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  const tP = { value: tex }, uMouth = { value: new THREE.Vector4(-1, 0, 0, 0) }, uRes = { value: new THREE.Vector2() }, uSun = { value: new THREE.Vector3(0, 1, 0) }, uDark = { value: .5 };
  const inject = (s, joints) => {
  s.fragmentShader = '#define NO_BREACH\n' + s.fragmentShader;      // people are never cut by a way through a wall
    s.uniforms.tP = tP; s.uniforms.uJ = { value: new THREE.Vector2(joints.sh, joints.hip) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SKIN);
  };
  const body = (joints, detail) => {
    const m = new THREE.MeshLambertMaterial(); m.defines = { WX_SNOW: .35, ...detail && { DETAIL: 1 } };
    m.onBeforeCompile = s => { inject(s, joints);
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'person(position, normal); vec3 objectNormal = gN;').replace('#include <begin_vertex>', 'vec3 transformed = gP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + STAIN + PAINT).replace('#include <color_fragment>', PAINT_MAIN);
    };
    m.customProgramCacheKey = () => 'people' + (detail ? 1 : 0); return m;
  };
  // The exact sun shadow of a person is the body squashed onto the ground along the light. Every pixel writes the depth of the ground
  // plane under that person, computed only from its screen position: a second triangle of the same shadow is then rejected and cannot darken twice.
  const shadow = joints => {
    const m = new THREE.ShadowMaterial({ transparent: true, depthFunc: THREE.LessDepth, depthWrite: true, side: THREE.DoubleSide });
    m.onBeforeCompile = s => { inject(s, joints); s.uniforms.uRes = uRes; s.uniforms.uSun = uSun; s.uniforms.uDark = uDark;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSun; flat varying vec4 vP, vN0, vO;')
        .replace('#include <beginnormal_vertex>', 'person(position, normal); gP.y = max(gP.y-R[13].w, 0.); gP.xz -= uSun.xz/uSun.y*gP.y; gP.y = gHide ? -5. : .006+R[13].w; vec3 objectNormal = vec3(0.,1.,0.);\nvP = vec4(projectionMatrix[0][0], projectionMatrix[1][1], projectionMatrix[2][2], projectionMatrix[3][2]); vN0 = vec4(-R[13].y,1.,-R[13].z,0.); vO = vec4(R[0].x+modelMatrix[3].x, R[13].x+.006, R[0].z+modelMatrix[3].z, 0.);')
        .replace('#include <begin_vertex>', 'vec3 transformed = gP;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 uRes; uniform float uDark; flat varying vec4 vP, vN0, vO; varying float vFade;')
        .replace(/gl_FragColor = vec4\(.*\);/, `gl_FragColor = vec4(vec3(.01,.012,.02), uDark*vFade*getShadowMask());
  vec2 q = gl_FragCoord.xy/uRes*2.-1.; vec3 d = vec3(q.x/vP.x, q.y/vP.y, -1.)*mat3(viewMatrix); float t = dot(vN0.xyz, vO.xyz-cameraPosition)/dot(vN0.xyz, d); gl_FragDepth = t > 0. ? clamp(((-vP.z*t+vP.w)/t)*.5+.5,0.,1.) : gl_FragCoord.z;`);
    };
    m.customProgramCacheKey = () => 'peopleShadow'; return m;
  };
  // Soft darkening right under the feet, for shade, night and slow devices. Standard chunks, so the terrain can lift it.
  const blob = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tP, uK: { value: .4 } },
    vertexShader: `#include <common>
uniform sampler2D tP; attribute float iId; varying vec2 q; varying float f;
void main(){ int id=int(iId+.5); vec4 a=texelFetch(tP,ivec2(0,id),0), b=texelFetch(tP,ivec2(2,id),0), c=texelFetch(tP,ivec2(6,id),0), e=texelFetch(tP,ivec2(1,id),0); float fl=texelFetch(tP,ivec2(13,id),0).w;
 #include <begin_vertex>
 q=position.xz*2.; float l=abs(sin(c.w)); f=b.w*(1.-smoothstep(0.,1.2,a.y-fl)); vec2 p=position.xz*vec2(.93,.93+l*2.)*e.w; float C=cos(a.w), S=sin(a.w);
 transformed=vec3(a.x+C*p.x+S*p.y, .004+fl, a.z+C*p.y-S*p.x);
 #include <project_vertex>
}`,
    fragmentShader: 'uniform float uK; varying vec2 q; varying float f; void main(){ float d=max(0.,1.-length(q)); gl_FragColor=vec4(.0,.0,.01,uK*f*d*d*(3.-2.*d)); }' });
  const avatar = (o, flat) => {
    const m = new THREE.MeshLambertMaterial(); m.defines = { AVATAR: 1, WX_SNOW: .35 };
    m.onBeforeCompile = s => { inject(s, o.J); s.uniforms.uMouth = uMouth; s.uniforms.tA = { value: o.tex }; s.uniforms.uLum = { value: new THREE.Vector3(...o.lum) }; s.uniforms.uChroma = { value: new THREE.Vector2(...o.chroma) }; s.uniforms.uEye = { value: o.eye };
      s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'person(position, normal); vec3 objectNormal = gN;').replace('#include <begin_vertex>', 'vec3 transformed = gP;');
      if (flat) s.vertexShader = '#define NO_TERRAIN\n' + s.vertexShader;
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCol, vR; flat varying ivec4 vI; varying float vFade; varying vec2 vUvA; varying vec4 vT; varying float vChk; uniform sampler2D tA; uniform vec2 uChroma; uniform float uEye;\n' + STAIN).replace('#include <color_fragment>', AVATAR_MAIN);
    };
    m.customProgramCacheKey = () => 'avatar' + (flat ? 1 : 0); return m;
  };
  return { data, tex, body, avatar, shadow, blob, uRes, uSun, uDark, tP, uMouth };
}
