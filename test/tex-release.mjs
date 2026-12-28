// node test/tex-release.mjs — lib/tex-release.js exercised offline (no WebGL): release rules, shared users, single dispose.
import { texRelease } from '../lib/tex-release.js';

let failed = 0;
const check = (name, ok, note = '') => { if (!ok) failed++; console.log(`${ok ? 'ok  ' : 'NO  '} ${name}${note ? ` (${note})` : ''}`); };
class Canvas {} class Off {}
if (typeof globalThis.HTMLCanvasElement !== 'function') globalThis.HTMLCanvasElement = Canvas;
if (typeof globalThis.OffscreenCanvas !== 'function') globalThis.OffscreenCanvas = Off;
const tex = (name, canvas = true) => ({ isTexture: true, isRenderTargetTexture: false, name, image: canvas ? new Canvas() : {}, disposals: 0, dispose() { this.disposals++; } });
const mat = (...textures) => ({ map: textures[0] || null, extra: textures[1] || null, uniforms: {} });
const mesh = (material, visible = true, farOff = false) => ({ material, visible, userData: { farOff }, parent: null });
const make = objs => ({ mode: 'walk', scene: { traverse(fn) { for (const o of objs) fn(o); } } });
const run = (rel, seconds) => { for (let t = 0; t < seconds - 1e-9; t += .5) rel(.5); };

// 1. far / hidden canvas textures are released, exactly once while they stay unused
{
  const a = tex('farA'), b = tex('hiddenB');
  const rel = texRelease(make([mesh(mat(a), true, true), mesh(mat(b), false, false)]));
  run(rel, 4); check('1a: nessun rilascio prima di 4 giri (2 s)', a.disposals === 0 && b.disposals === 0, `${a.disposals}/${b.disposals}`);
  run(rel, 24); check('1b: texture lontana/nascosta rilasciata una volta dopo ~16-24 s', a.disposals === 1 && b.disposals === 1, `${a.disposals}/${b.disposals}`);
  run(rel, 120); check('1c: dopo 144 s di inutilizzo il dispose NON viene ripetuto', a.disposals === 1 && b.disposals === 1, `${a.disposals}/${b.disposals}`);
}

// 2. shared material: one visible user protects the texture, then it can be released once every user is hidden
{
  const shared = tex('shared');
  const vis = mesh(mat(shared), true, false), hid = mesh(mat(shared), false, false);
  const rel = texRelease(make([hid, vis]));
  run(rel, 60); check('2a: materiale condiviso da mesh visibile + nascosto: 0 rilasci', shared.disposals === 0, `${shared.disposals}`);
  vis.visible = false;
  run(rel, 30); check('2b: nascosti tutti gli utenti, rilasciata una volta', shared.disposals === 1, `${shared.disposals}`);
  run(rel, 60); check('2c: nessun dispose ripetuto', shared.disposals === 1, `${shared.disposals}`);
}

// 3. non-canvas textures (avatar bitmaps, data textures) and render targets are never touched
{
  const bmp = tex('avatarBitmap', false), rt = tex('renderTarget'); rt.isRenderTargetTexture = true;
  const rel = texRelease(make([mesh(mat(bmp), false, true), mesh(mat(rt), false, true)]));
  run(rel, 80); check('3: bitmap e render target ignorati', bmp.disposals === 0 && rt.disposals === 0, `${bmp.disposals}/${rt.disposals}`);
}

// 4. flight mode is a no-op
{
  const t = tex('poster');
  const ctx = make([mesh(mat(t), false, true)]); ctx.mode = 'fly';
  const rel = texRelease(ctx); run(rel, 80);
  check('4: in volo nessun rilascio', t.disposals === 0, `${t.disposals}`);
}

// 5. reuse after release: protected while visible again, then one new release if unused again
{
  const t = tex('posterReuse'); const m = mesh(mat(t), true, true);
  const rel = texRelease(make([m]));
  run(rel, 30); check('5a: primo rilascio', t.disposals === 1, `${t.disposals}`);
  m.userData.farOff = false; run(rel, 40); check('5b: tornato visibile resta protetto', t.disposals === 1, `${t.disposals}`);
  m.userData.farOff = true; run(rel, 40); check('5c: di nuovo inutilizzato: un solo nuovo rilascio', t.disposals === 2, `${t.disposals}`);
  run(rel, 80); check('5d: e non si ripete', t.disposals === 2, `${t.disposals}`);
}

// 6. short absence inside the grace window does not release
{
  const t = tex('brieflyHidden'); const m = mesh(mat(t), false, false);
  const rel = texRelease(make([m]));
  run(rel, 5); m.visible = true; run(rel, 40);
  check('6: assenza breve (< 4 giri) non rilascia', t.disposals === 0, `${t.disposals}`);
}

// 7. object without material and object parent-hidden are tolerated
{
  const t = tex('parentHidden'); const parent = { visible: false, parent: null }; const m = mesh(mat(t), true, false); m.parent = parent;
  const rel = texRelease(make([{}, m]));
  run(rel, 40); check('7: padre nascosto conta come non usato, nessun errore su oggetti senza materiale', t.disposals === 1, `${t.disposals}`);
}

console.log(failed ? `\n${failed} controlli falliti` : '\ntutti i controlli superati');
process.exitCode = failed ? 1 : 0;
