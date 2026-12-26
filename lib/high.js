// What smoking and drinking do to the player. Erba and hashish are two substances with their own rise, length, look and pace:
// every joint raises the level of the same substance (back-to-back joints meet tolerance and a cap), while different substances
// add up in intensity and look instead of replacing each other; overdoing anything ends in "bordata". The finished picture is
// copied and drawn again through one full-screen pass, only while something is felt. Driving reads `drive` to alter the controls.
import * as THREE from 'three';
const KINDS = {
  //        gain per joint, seconds to come up, seconds to fade
  erba: { gain: .62, up: 9, down: 105 },
  hash: { gain: .66, up: 16, down: 150 },
};
const CAP = 2.8, MAX_TOL = 2;               // top intensity of one substance (about five rapid joints) and the tolerance from recent use
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export function highness(ctx, say) {
  const { renderer, scene, camera } = ctx, want = { erba: 0, hash: 0 }, now = { erba: 0, hash: 0 }, tol = { erba: 0, hash: 0 }, hits = { erba: 0, hash: 0 };
  let over = 0, sick = 0, drunk = 0, sober = 0, load = 0, t = 0, on = false, note = 12, cur = null, prev = null, warm = false;
  // how strongly each part of the game is affected; driving.js multiplies these by its own limits
  const drive = { amount: 0, steer: 0, wobble: 0, gas: 0, brake: 0, drift: 0, sway: 0 };
  const U = { tex: { value: null }, old: { value: null }, e: { value: 0 }, h: { value: 0 }, o: { value: 0 }, a: { value: 0 }, t: { value: 0 }, lid: { value: 0 }, asp: { value: 1 }, trail: { value: 0 } };
  const pass = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 q; uniform sampler2D tex, old; uniform float e,h,o,a,t,lid,asp,trail;
vec3 hue(vec3 c,float a){ const vec3 k=vec3(.57735); float s=sin(a),C=cos(a); return c*C+cross(k,c)*s+k*dot(k,c)*(1.-C); }
void main(){
  // above the first level the strength keeps growing, but softly, so that the cap is never a wall
  float E=e>1.?1.+(e-1.)*.55:e; float H=h>1.?1.+(h-1.)*.55:h; float M=min(E,H);
  // too much: the view turns slowly around the centre with a bounded angle, so it never goes upside down
  float spin=o*min(1.,.25+.75*o)*.62*sin(t*.6)+a*.15*min(1.,.35+.65*a)*sin(t*.72);
  float cs=cos(spin),sn=sin(spin); vec2 rc=vec2(q.x-.5,q.y-.5); rc=vec2(rc.x*cs-rc.y*sn,rc.x*sn+rc.y*cs);
  vec2 qq=.5+rc, d=rc*vec2(asp,1.); float r=length(d);
  // erba: the picture breathes in slow waves. hashish: it sags and pulls inwards, like a tunnel. mixed: both, plus a slow cross beat
  vec2 u=qq; float w=E*.0052+M*.0038+o*.014+a*.0038;
  u+=w*vec2(sin(qq.y*9.+t*.9)+.5*sin(qq.y*21.-t*1.3), cos(qq.x*8.+t*.75)+.5*cos(qq.x*17.-t*1.1))*(.35+r);
  u-=rc*(E*.011*sin(t*.55)+H*(.016+.012*sin(t*.33))+M*.008*sin(t*.77+1.2)+o*.036*sin(t*.8)+a*.026*sin(t*.84)); u.x+=a*.006*sin(t*.62+qq.y*4.5);
  u.y+=H*.0055*sin(t*.42+qq.x*2.5)+E*H*.0022*sin(t*.61+qq.y*5.);
  u=clamp(u,.002,.998);
  float sp=(E*.0028+M*.0016+o*.007+a*.0042)*(.25+r*2.2); vec2 dir=r>.001?d/r:vec2(0.);
  float soft=(H*.95+M*.32)*smoothstep(.16,.75,r)*2.7+o*1.6*(.5+.5*sin(t*.7))+a*.52;
  vec3 col=vec3(textureLod(tex,u+dir*sp,soft).r, textureLod(tex,u,soft).g, textureLod(tex,u-dir*sp,soft).b);
  vec3 glow=textureLod(tex,u,4.5).rgb+textureLod(tex,u,6.).rgb*.7; float L=dot(col,vec3(.3,.59,.11));
  // erba: vivid, sunny colours that slowly drift, light spilling out of bright things
  vec3 Ectx=mix(vec3(L),col,1.55+.4*min(E,1.5)); Ectx=hue(Ectx,.16*sin(t*.23+r*2.)+.05*(E-1.)); Ectx+=glow*glow*(.22+.06*E); Ectx*=vec3(1.05,1.03,.95); Ectx+=.02*sin(vec3(0.,2.1,4.2)+t*.5+r*6.);
  // hashish: amber, muted, dark at the edges
  vec3 Hctx=mix(vec3(L),col,.62)*vec3(1.08,.93,.70); Hctx=Hctx*.9+glow*.06; Hctx*=1.-smoothstep(.22,.95,r)*min(.86,.78+H*.06);
  // both are added to the base picture: mixing gives the colours of erba inside the tunnel of hashish, not one instead of the other
  vec3 base=col; col+=(Ectx-base)*min(1.,E)*(1.-.18*min(1.,H)); col+=(Hctx-base)*min(1.,H)*.88;
  col+=M*.035*vec3(sin(t*.63+r*4.),sin(t*.47+2.+r*3.),sin(t*.71+4.+r*2.));
  // alcohol: warm, soft-focus double vision that adds on top of the other substances (never replaces them)
  vec3 Adup=textureLod(tex,u+rc*(.012+.007*sin(t*.85))+vec2(.004*sin(t*1.1),.003*cos(t*.9)),2.2).rgb;
  col=mix(col,Adup,min(.42,a*.24));
  col=mix(col,col*vec3(1.07,.95,.83)+glow*.06,min(.8,a*.34));
  col+=a*.028*vec3(1.,.7,.42)*(.5+.5*sin(t*.95));
  vec3 P=texture2D(old,qq-rc*(.0038*H+.0016*M)).rgb; col=mix(col,max(col*.82,P),trail);
  col=mix(col,vec3(dot(col,vec3(.33)))+.18,clamp(o*.48*(.5+.5*sin(t*1.1))+M*.07*(.5+.5*sin(t*.7+1.)),0.,.82));
  col*=1.-o*.22*smoothstep(.3,1.,r);
  // heavy eyelids
  float Ld=min(.86,lid); float lip=abs(rc.y)*2.+.18*rc.x*rc.x; col*=1.-smoothstep(1.-Ld-.10,1.-Ld+.04,lip);
  gl_FragColor=vec4(col,1.);
}` });
  const S2 = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pass); quad.frustumCulled = false; S2.add(quad); S2.matrixAutoUpdate = false;
  const size = new THREE.Vector2(), grab = (w, h, mips) => { const x = new THREE.FramebufferTexture(w, h); x.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = mips; return x; };
  const base = ctx.render, draw = () => base ? base() : ctx.drawScene ? ctx.drawScene() : renderer.render(scene, camera), soft = x => x > 1 ? 1 + (x - 1) * .55 : x;
  function render() {
    const e = soft(now.erba), h = soft(now.hash), mx = Math.min(e, h), al = Math.min(1.8, drunk), walk = ctx.mode === 'walk'; if (!walk) { draw(); warm = false; return; }
    // the head sways: light and floating with erba, slow and heavy with hashish, both together when mixed; driving keeps most of it
    const k = ctx.driver ? .72 : 1;
    const roll = k * (e * .018 * Math.sin(t * .7) + h * .034 * Math.sin(t * .38) + mx * .022 * Math.sin(t * .91 + 1.3) + over * .075 * Math.sin(t * .9) + al * .026 * Math.sin(t * .56));
    const nod = k * (e * .008 * Math.sin(t * .93 + 1) - h * .016 * (1 + Math.sin(t * .31)) + mx * .007 * Math.sin(t * .81) + over * .03 * Math.sin(t * 1.3) + al * .015 * Math.sin(t * 1.05 + 2));
    const yaw = k * (e * .012 * Math.sin(t * .51) + h * .02 * Math.sin(t * .27 + 2) + mx * .014 * Math.sin(t * .63 + .7) + over * .06 * Math.sin(t * .6) + al * .03 * Math.sin(t * .48 + 1.1));
    const q0 = camera.quaternion.clone(), f0 = camera.fov;
    turn.set(nod, yaw, roll); camera.quaternion.multiply(tq.setFromEuler(turn));
    camera.fov = f0 * (1 + e * .032 * Math.sin(t * .45) + mx * .022 * Math.sin(t * .78 + 1) + over * .035 * Math.sin(t * .6) - h * .028 - h * .016 * Math.sin(t * .33) + al * .028 * Math.sin(t * .66));
    camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    draw(); camera.quaternion.copy(q0); camera.fov = f0; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    renderer.getDrawingBufferSize(size); if (!cur || cur.image.width !== size.x || cur.image.height !== size.y) { cur?.dispose(); prev?.dispose(); cur = grab(size.x, size.y, true); prev = grab(size.x, size.y, false); warm = false; }
    renderer.copyFramebufferToTexture(cur); { const gl = renderer.getContext(), st = renderer.state; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, renderer.properties.get(cur).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); st.unbindTexture(); }      // the smaller copies give the blur and the glow; Three.js does not make them here
    U.tex.value = cur; U.old.value = prev; U.asp.value = size.x / size.y; U.trail.value = warm ? Math.min(.82, h * .36 + over * .25 + Math.min(now.erba, now.hash) * .14) : 0;
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(S2, cam); renderer.autoClear = ac; renderer.copyFramebufferToTexture(prev); warm = true;
  }
  const turn = new THREE.Euler(), tq = new THREE.Quaternion();
  const LINES = {
    erba: ['Che colori, oggi…', 'Aspetta, ma i portici respirano?', 'Fame chimica: ci vorrebbe una crescentina.', 'Ti viene da ridere senza motivo.', 'Quanto è bella Bologna.'],
    hash: ['Hai le gambe di piombo.', 'Gli occhi si chiudono da soli…', 'Tutto è lento e ovattato.', 'Una panchina. Ti servirebbe una panchina.', 'Bocca asciutta: acqua, subito.'],
    mix: ['Erba e hash insieme: i colori scivolano dentro il tunnel.', 'Misto: il tempo si allunga e i portici si piegano.', 'Una cosa tira su, l’altra giù: la testa va per conto suo.', 'Bocca secca e testa leggera: meglio andare piano.'],
    alcMix: ['Erba e alcol insieme: la stanza gira più del dovuto.', 'Misto con la birra: meglio sedersi e bere acqua.', 'Il pavimento ondeggia, e non è solo l’erba.', 'Troppe cose insieme: fermati un momento.'],
    heavy: ['Sei andato oltre: il cuore batte forte, meglio fermarsi.', 'Troppo: la testa gira e le gambe non rispondono.', 'Ancora? Il corpo dice basta, ascoltalo.', 'L’effetto è pesante: respira e lascia passare un po’ di tempo.'],
    drunk: ['Offri tu il prossimo giro?', 'Ti senti simpaticissimo.', 'I portici ondeggiano appena.', 'Magari adesso un bicchiere d’acqua.'],
    over: ['Bordata! Gira tutto: fermati e respira.', 'Ti senti pallido. Meglio sederti un attimo.', 'Troppo: chiudi gli occhi e aspetta che passi.'],
  };
  const levelNow = () => { const total = now.erba + now.hash + drunk * .9; return over > .5 && sick > .25 ? 5 : total >= 2.45 ? 5 : total >= 1.75 ? 4 : total >= 1.05 ? 3 : total >= .42 ? 2 : total >= .08 ? 1 : 0; };
  const tagFor = l => l <= 1 ? ' · leggero' : l === 2 ? '' : l === 3 ? ' · forte' : l === 4 ? ' · pesante' : ' · troppo';
  const clearDrive = () => { drive.amount = drive.steer = drive.wobble = drive.gas = drive.brake = drive.drift = drive.sway = 0; };
  const api = {
    pace: 1, jump: 1, levels: now, want, stacks: hits, tolerance: tol, drive,
    take(kind, much = 1) {
      const k = KINDS[kind]; if (!k) return;
      // recent joints blunt the next one a little (tolerance), but every joint still raises the level until the cap
      const dim = Math.max(.38, 1 / (1 + .55 * tol[kind])), before = want[kind], add = k.gain * much * dim;
      want[kind] = Math.min(CAP, before + add); hits[kind] += much; tol[kind] = Math.min(MAX_TOL, tol[kind] + .5 * much); note = Math.min(note, 6);
      return { kind, dose: hits[kind], peak: want[kind], capped: want[kind] >= CAP - 1e-3 };
    },
    drink(a) { sober = Math.max(0, Math.min(1.3, sober + a)); }, wake() { sober *= .8; want.hash *= .8; }, get drunk() { return drunk; },
    get level() { return levelNow(); }, get load() { return load; }, get mix() { return Math.min(now.erba, now.hash); },
    clear() { want.erba = want.hash = now.erba = now.hash = tol.erba = tol.hash = hits.erba = hits.hash = 0; over = sick = drunk = sober = load = 0; api.pace = api.jump = 1; clearDrive(); },
    get text() {
      if (over > .3 && sick > .2) return 'bordata';
      const e = now.erba, h = now.hash, thc = e + h, l = levelNow(), tag = e + h > 2.45 || l === 5 ? ' · troppo' : tagFor(l), al = drunk > .2;
      if (thc > .15) {
        const both = e > .15 && h > .15;
        if (both) return 'fatto misto' + (al ? ' · erba + hashish + alcol' : '') + tag;
        if (al) return `fatto misto · ${e > .15 ? 'erba' : 'hashish'} + alcol` + tag;
        return (e > .15 ? 'fatto · erba' : 'fatto · hashish') + tag;
      }
      if (drunk > .85) return 'ubriaco';
      if (drunk > .4) return 'brillo';
      if (drunk > .18) return 'alticcio';
      return '';
    },
    update(dt) {
      let any = 0; for (const k in KINDS) { const K = KINDS[k]; tol[k] = Math.max(0, tol[k] * Math.exp(-dt / 36)); if (tol[k] < .002) tol[k] = 0; want[k] = Math.max(0, want[k] - dt / K.down * (.32 + .5 * Math.min(1.2, want[k]))); now[k] += (want[k] - now[k]) * Math.min(1, dt / K.up * (2.2 + 1.4 * Math.min(1.5, now[k]))); if (want[k] === 0 && now[k] < .004) { now[k] = 0; hits[k] = 0; } any += now[k]; }
      // mixed substances add up: erba + hashish, and both with alcohol; tolerance from rapid joints also weighs on the body
      const e = now.erba, h = now.hash, mx = Math.min(e, h), thc = e + h, alcoLoad = Math.min(thc, drunk * 1.35), cross = mx * .55 + alcoLoad * .32;
      load = thc + cross + drunk * 1.05 + (tol.erba + tol.hash) * .07;
      const sickT = Math.max(0, Math.min(1, (load - 1.75) * .58)); sick += (sickT - sick) * Math.min(1, dt * .32); if (sickT === 0 && sick < .003) sick = 0;
      sober = Math.max(0, sober - dt / 260); drunk += (sober - drunk) * Math.min(1, dt * .3); if (!sober && drunk < .01) drunk = 0;
      const alco = Math.min(.7, Math.max(0, drunk - .2) * .8); over = Math.max(sick, alco, Math.min(.72, cross * .22 + Math.max(0, load - 2.4) * .18));      // two drinks are felt, four make the street sway
      const live = any > .004 || over > .004 || drunk > .004; if (live !== on) { on = live; ctx.render = live ? render : base; warm = false; } if (!live) { api.pace = api.jump = 1; clearDrive(); return; }
      t += dt; U.e.value = Math.min(CAP, now.erba); U.h.value = Math.min(CAP, now.hash); U.o.value = Math.min(1, over); U.a.value = Math.min(1.8, drunk); U.t.value = t;
      const b = (t * .19 + .3 * Math.sin(t * .13)) % 1; U.lid.value = Math.min(1.25, now.hash) * (.13 + .05 * Math.sin(t * .5) + (b > .93 ? Math.sin((b - .93) / .07 * Math.PI) * .8 : 0));      // now and then the eyes nearly close
      // walking: each level slows and wobbles more; erba also lifts the jump, hashish drags it down
      let pace = 1 - .135 * e - .27 * h - .22 * over - .06 * mx - .05 * Math.min(1.5, drunk); pace = Math.max(.34, pace);
      if (e > 1.5 || h > 1.5 || over > .25 || drunk > .3) { const wob = Math.min(.17, .035 * Math.max(0, Math.max(e, h) - 1.1) + .22 * over + .07 * drunk); pace *= 1 + wob * Math.sin(t * 2.1); }
      api.pace = pace; api.jump = Math.max(.55, 1 + .2 * Math.min(2, e) + .04 * mx - .3 * Math.min(1.8, h) - .12 * over);
      // driving impairment grows with every substance and they all add up; zero again once sober
      const imp = Math.min(2.2, .55 * e + .75 * h + .9 * drunk + .35 * mx + .3 * sick);
      drive.amount = imp; drive.steer = Math.min(.9, .55 * imp); drive.wobble = Math.min(.26, .04 * imp + .035 * imp * imp); drive.gas = Math.min(.8, .48 * imp); drive.brake = Math.min(.78, .42 * imp); drive.drift = Math.min(.14, .035 * imp); drive.sway = Math.min(1.7, .62 * imp);
      if ((note -= dt) < 0) {
        note = 22 + Math.random() * 18;
        if (Math.max(thc, drunk, over) > .25) {
          const key = over > .3 && sick > .2 ? 'over' : mx > .15 && drunk > .25 ? 'alcMix' : mx > .15 ? 'mix' : drunk > .4 && thc < .15 ? 'drunk' : thc > 1.7 && Math.random() < .55 ? 'heavy' : h > e ? 'hash' : 'erba';
          const l = LINES[key]; say?.(l[Math.floor(Math.random() * l.length)]);
        }
      }
    } };
  return api;
}
