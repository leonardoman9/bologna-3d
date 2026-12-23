// What smoking does to the player. Two different states, erba and hashish, each with its own rise, length, look and pace; mixing or
// overdoing them adds a third one, "bordata". The finished picture is copied and drawn again through one full-screen pass, only while something is felt.
import * as THREE from 'three';
const KINDS = {
  //        gain per joint, seconds to come up, seconds to fade
  erba: { gain: .62, up: 9, down: 105 },
  hash: { gain: .66, up: 16, down: 150 },
};
export function highness(ctx, say) {
  const { renderer, scene, camera } = ctx, want = { erba: 0, hash: 0 }, now = { erba: 0, hash: 0 }; let over = 0, sick = 0, drunk = 0, sober = 0, t = 0, on = false, note = 12, cur = null, prev = null, warm = false;
  const U = { tex: { value: null }, old: { value: null }, e: { value: 0 }, h: { value: 0 }, o: { value: 0 }, t: { value: 0 }, lid: { value: 0 }, asp: { value: 1 }, trail: { value: 0 } };
  const pass = new THREE.ShaderMaterial({ uniforms: U, depthTest: false, depthWrite: false, toneMapped: false, vertexShader: 'varying vec2 q; void main(){ q=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 q; uniform sampler2D tex, old; uniform float e,h,o,t,lid,asp,trail;
vec3 hue(vec3 c,float a){ const vec3 k=vec3(.57735); float s=sin(a),C=cos(a); return c*C+cross(k,c)*s+k*dot(k,c)*(1.-C); }
void main(){
  vec2 c=q-.5, d=c*vec2(asp,1.); float r=length(d);
  // erba: the picture breathes in slow waves. hashish: it sags and pulls inwards, like a tunnel
  vec2 u=q; float w=e*.0055+o*.012;
  u+=w*vec2(sin(q.y*9.+t*.9)+.5*sin(q.y*21.-t*1.3), cos(q.x*8.+t*.75)+.5*cos(q.x*17.+t*1.1))*(.35+r);
  u-=c*(e*.012*sin(t*.55)+h*(.02+.014*sin(t*.33))+o*.03*sin(t*.8));
  u.y+=h*.006*sin(t*.42+q.x*2.5); u=clamp(u,.002,.998);
  float sp=(e*.0032+o*.007)*(.25+r*2.2); vec2 dir=r>.001?c/r:vec2(0.);
  float soft=h*smoothstep(.16,.75,r)*2.7+o*1.6*(.5+.5*sin(t*.7));
  vec3 col=vec3(textureLod(tex,u+dir*sp,soft).r, textureLod(tex,u,soft).g, textureLod(tex,u-dir*sp,soft).b);
  vec3 glow=textureLod(tex,u,4.5).rgb+textureLod(tex,u,6.).rgb*.7; float L=dot(col,vec3(.3,.59,.11));
  // erba: vivid, sunny colours that slowly drift, light spilling out of bright things
  vec3 E=mix(vec3(L),col,1.55); E=hue(E,.16*sin(t*.23+r*2.)); E+=glow*glow*.22; E*=vec3(1.05,1.03,.95); E+=.02*sin(vec3(0.,2.1,4.2)+t*.5+r*6.);
  col=mix(col,E,min(1.,e));
  // hashish: amber, muted, dark at the edges
  vec3 H=mix(vec3(L),col,.62)*vec3(1.08,.93,.70); H=H*.9+glow*.06; H*=1.-smoothstep(.22,.95,r)*.78;
  col=mix(col,H,min(1.,h));
  vec3 P=texture2D(old,q-c*(.004*h)).rgb; col=mix(col,max(col*.82,P),trail);
  col=mix(col,vec3(dot(col,vec3(.33)))+.18,o*.45*(.5+.5*sin(t*1.1)));
  // heavy eyelids
  float lip=abs(c.y)*2.+.18*c.x*c.x; col*=1.-smoothstep(1.-lid-.10,1.-lid+.04,lip);
  gl_FragColor=vec4(col,1.);
}` });
  const S2 = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pass); quad.frustumCulled = false; S2.add(quad); S2.matrixAutoUpdate = false;
  const size = new THREE.Vector2(), grab = (w, h, mips) => { const x = new THREE.FramebufferTexture(w, h); x.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; x.magFilter = THREE.LinearFilter; x.generateMipmaps = mips; return x; };
  const base = ctx.render;
  function render() {
    const e = now.erba, h = now.hash, walk = ctx.mode === 'walk'; if (!walk) { base ? base() : renderer.render(scene, camera); warm = false; return; }
    // the head sways: light and floating with erba, slow and heavy with hashish
    const k = ctx.driver ? .35 : 1, roll = k * (e*.018*Math.sin(t*.7) + h*.034*Math.sin(t*.38) + over*.075*Math.sin(t*.9)), nod = k * (e*.008*Math.sin(t*.93+1) - h*.016*(1+Math.sin(t*.31)) + over*.03*Math.sin(t*1.3)), yaw = k * (e*.012*Math.sin(t*.51) + h*.02*Math.sin(t*.27+2) + over*.06*Math.sin(t*.6)), q0 = camera.quaternion.clone(), f0 = camera.fov;
    turn.set(nod, yaw, roll); camera.quaternion.multiply(tq.setFromEuler(turn)); camera.fov = f0 * (1 + e*.05*Math.sin(t*.45) - h*.05); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    base ? base() : renderer.render(scene, camera); camera.quaternion.copy(q0); camera.fov = f0; camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    renderer.getDrawingBufferSize(size); if (!cur || cur.image.width !== size.x || cur.image.height !== size.y) { cur?.dispose(); prev?.dispose(); cur = grab(size.x, size.y, true); prev = grab(size.x, size.y, false); warm = false; }
    renderer.copyFramebufferToTexture(cur); { const gl = renderer.getContext(), st = renderer.state; st.activeTexture(gl.TEXTURE0); st.bindTexture(gl.TEXTURE_2D, renderer.properties.get(cur).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); st.unbindTexture(); }      // the smaller copies give the blur and the glow; Three.js does not make them here
    U.tex.value = cur; U.old.value = prev; U.asp.value = size.x / size.y; U.trail.value = warm ? Math.min(.8, h*.62 + over*.25) : 0;
    const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(S2, cam); renderer.autoClear = ac; renderer.copyFramebufferToTexture(prev); warm = true;
  }
  const turn = new THREE.Euler(), tq = new THREE.Quaternion();
  const LINES = {
    erba: ['Che colori, oggi…', 'Aspetta, ma i portici respirano?', 'Fame chimica: ci vorrebbe una crescentina.', 'Ti viene da ridere senza motivo.', 'Quanto è bella Bologna.'],
    hash: ['Hai le gambe di piombo.', 'Gli occhi si chiudono da soli…', 'Tutto è lento e ovattato.', 'Una panchina. Ti servirebbe una panchina.', 'Bocca asciutta: acqua, subito.'],
    drunk: ['Offri tu il prossimo giro?', 'Ti senti simpaticissimo.', 'I portici ondeggiano appena.', 'Magari adesso un bicchiere d’acqua.'],
    over: ['Bordata! Gira tutto: fermati e respira.', 'Ti senti pallido. Meglio sederti un attimo.'],
  };
  const api = {
    pace: 1, jump: 1, levels: now,
    take(kind, much = 1) { const k = KINDS[kind]; if (!k) return; want[kind] = Math.min(1.35, want[kind] + k.gain * much); note = 7; },
    drink(a) { sober = Math.max(0, Math.min(1.3, sober + a)); }, wake() { sober *= .8; want.hash *= .8; }, get drunk() { return drunk; },
    clear() { want.erba = want.hash = now.erba = now.hash = over = sick = drunk = sober = 0; },
    get text() { return over > .3 && sick > .2 ? 'bordata' : drunk > .85 ? 'ubriaco' : drunk > .4 ? 'brillo' : now.erba > .15 && now.hash > .15 ? 'fatto misto' : now.erba > .15 ? 'fatto · erba' : now.hash > .15 ? 'fatto · hashish' : ''; },
    update(dt) {
      let any = 0; for (const k in KINDS) { const K = KINDS[k]; want[k] = Math.max(0, want[k] - dt / K.down * (.35 + want[k])); now[k] += (want[k] - now[k]) * Math.min(1, dt / K.up * 2.2); if (want[k] === 0 && now[k] < .004) now[k] = 0; any += now[k]; }
      const sum = now.erba + now.hash; sick += (Math.max(0, Math.min(1, (sum - 1.15) * 1.6)) - sick) * Math.min(1, dt * .25); if (sick < .003) sick = 0;
      sober = Math.max(0, sober - dt / 260); drunk += (sober - drunk) * Math.min(1, dt * .3); if (!sober && drunk < .01) drunk = 0; over = Math.max(sick, Math.min(.62, Math.max(0, drunk - .22) * .75));      // two drinks are felt, four make the street sway
      const live = any > .004 || over > .004; if (live !== on) { on = live; ctx.render = live ? render : base; warm = false; } if (!live) { api.pace = api.jump = 1; return; }
      t += dt; U.e.value = Math.min(1, now.erba); U.h.value = Math.min(1, now.hash); U.o.value = over; U.t.value = t;
      const b = (t * .19 + .3 * Math.sin(t * .13)) % 1; U.lid.value = Math.min(1, now.hash) * (.13 + .05 * Math.sin(t * .5) + (b > .93 ? Math.sin((b - .93) / .07 * Math.PI) * .8 : 0));      // now and then the eyes nearly close
      api.pace = Math.max(.42, 1 - .16 * Math.min(1, now.erba) - .36 * Math.min(1, now.hash) - .2 * over) * (over > .3 ? .85 + .15 * Math.sin(t * 2) : 1); api.jump = 1 + .22 * Math.min(1, now.erba) - .35 * Math.min(1, now.hash);
      if ((note -= dt) < 0) { note = 24 + Math.random() * 20; const l = LINES[drunk > .4 && sick < .2 ? 'drunk' : over > .3 ? 'over' : now.hash > now.erba ? 'hash' : 'erba']; if (Math.max(now.erba, now.hash, drunk) > .25) say?.(l[Math.floor(Math.random() * l.length)]); }
    } };
  return api;
}
