// URL=http://127.0.0.1:8150/ node test/people-motion.mjs /tmp/people-after
// Same camera, seeded city and sequence for before/after. Canvas-only video contains no audio.
import { open } from './chrome.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const dir = process.argv[2];
if (!dir) throw new Error('Provide an output directory');
mkdirSync(dir, { recursive: true });
const url = new URL(process.env.URL || 'http://127.0.0.1:8150/'); url.searchParams.set('debug', '1');
const g = await open(url.href, { size: '1280,800' });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const save = async name => {
  const shot = await g.send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(dir, name + '.png'), Buffer.from(shot.data, 'base64'));
};
const metrics = [];
try {
  await g.send('Page.addScriptToEvaluateOnNewDocument', { source: `let seed = 127712; Math.random = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) / 4294967296; };` });
  await g.send('Page.reload');
  await g.until('window.bologna?.farReady && bologna.people && bologna.photo');
  await g.evaluate(`(()=>{const b=bologna; b.setTime(11); b.density=3; b.quality=2; b.renderer.setPixelRatio(.8); dispatchEvent(new Event('resize')); b.weather?.set('clear',true); b.placePlayer(20,20,0); b.look(0,0);})()`);
  await sleep(9000);
  for (const hour of [11, 23]) {
    await g.evaluate(`bologna.setTime(${hour});`); await sleep(3000);
    metrics.push({ hour, ...await g.evaluate(`new Promise(resolve => {
      let samples = [], last = 0, start = 0;
      function frame(t) {
        start ||= t; if (last) samples.push(t - last); last = t;
        if (t-start < 6000) return requestAnimationFrame(frame);
        samples.sort((a,b) => a-b); const b = bologna, info = b.renderer.info, gl = b.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info');
        const slow = samples.slice(-Math.max(1, Math.ceil(samples.length * .01)));
        resolve({ fps: 1000*samples.length/(t-start), low1: 1000*slow.length/slow.reduce((a,b)=>a+b,0), p99ms: samples[Math.floor(samples.length*.99)], quality:b.quality, density:b.density, people:b.people.count, drawn:b.people.drawn, peopleCalls:b.people.view.calls, peopleTriangles:b.people.view.tris, calls:info.render.calls, triangles:info.render.triangles, textures:info.memory.textures, geometries:info.memory.geometries, resolution:[gl.drawingBufferWidth,gl.drawingBufferHeight], gpu:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER) });
      } requestAnimationFrame(frame);
    })`) });
    await save('crowd-' + hour);
  }
  await g.evaluate(`(()=>{const b=bologna; b.setTime(11); b.placePlayer(20,20,0); b.look(0,-.12); window.subject=b.people.spawn({x:17,z:16,yaw:-Math.PI/2,age:1,reactive:false}); if(!subject)throw Error('subject unavailable'); subject.setPose('stand');})()`);
  await sleep(1200);
  const result = await g.evaluate(`new Promise(resolve => {
    const b=bologna, rec=new MediaRecorder(b.renderer.domElement.captureStream(30),{mimeType:'video/webm;codecs=vp8'}),chunks=[];
    const trace={}; const key=(type,code)=>dispatchEvent(new KeyboardEvent(type,{code,bubbles:true}));
    rec.ondataavailable=e=>chunks.push(e.data); rec.onstop=()=>{const f=new FileReader();f.onload=()=>resolve({trace,video:f.result.split(',')[1]}); f.readAsDataURL(new Blob(chunks,{type:'video/webm'}));};
    rec.start(); const x0=subject.x; subject.walkTo(23,16);
    setTimeout(()=>{trace.walked=Math.abs(subject.x-x0);trace.gait=subject.person.walkA;trace.finite=Array.from(subject.person.row).every(Number.isFinite);b.people.knock(subject.person,1.3,0);},3200);
    setTimeout(()=>{trace.fall=subject.person.state;},4000);
    setTimeout(()=>{trace.recovered=subject.person.state; trace.recoveredFinite=Array.from(subject.person.row).every(Number.isFinite); b.placePlayer(20,20,0);b.look(0,-.8);key('keydown','KeyW');},7600);
    setTimeout(()=>{key('keyup','KeyW');key('keydown','KeyA');},8500);
    setTimeout(()=>{key('keyup','KeyA');key('keydown','KeyS');},9400);
    setTimeout(()=>{key('keyup','KeyS');key('keydown','KeyQ');key('keyup','KeyQ');},10300);
    setTimeout(()=>{b.photo.open();b.photo.setMode('ext');b.photo.setOrbit(Math.PI,.12,3);},11700);
    setTimeout(()=>{trace.photo=!!b.photo.figure;trace.playerAge=b.photo.figure?.age;rec.stop();},14200);
  })`);
  writeFileSync(join(dir,'motion.webm'),Buffer.from(result.video,'base64'));
  await save('player-photo');
  await g.until('subject.person.state !== "fall"', 18000).then(()=>{result.trace.recoveredEventually=true;}).catch(()=>{result.trace.recoveredEventually=false;});
  if (process.env.INTERACTIONS === '1') {
    await g.evaluate(`(()=>{const b=bologna; b.photo.close(); b.placePlayer(20,20,0); b.look(0,-.1); window.testProps=[]; for (const [kind,pose,x] of [['pram','push',18],['bike','bike',20],['trolley','pull',22]]) {const h=b.people.spawn({x,z:16,yaw:Math.PI,age:1,reactive:false}); if(!h)throw Error('prop subject unavailable');h.person.prop=kind;h.setPose(pose);testProps.push(h);}})()`);
    await sleep(2200); await save('props');
    const interactions = await g.evaluate(`(()=>{const b=bologna, out={}; for(const h of testProps){const p=h.person, pts=new Float32Array(39); b.people.joints(p,pts);out[p.prop]={finite:pts.every(Number.isFinite),poseFinite:p.row.every(Number.isFinite),lock:p.lockPose};} const h=b.people.spawn({x:20,z:15,yaw:0,age:1,reactive:false});window.testPose=h;h.setPose('drink');return out;})()`);
    await sleep(650);
    interactions.drink = await g.evaluate('testPose.person.base===bologna.people.POSE.drink && testPose.person.lockPose');
    await g.evaluate(`testPose.setPose('sit')`); await sleep(900);
    interactions.sit = await g.evaluate('testPose.person.base===bologna.people.POSE.sit');
    await g.evaluate('bologna.people.hitByVehicle(testPose.person,3.8,0)'); await sleep(700);
    interactions.vehicleContact = await g.evaluate('testPose.person.state==="fall" && !!testPose.person.rag && testPose.person.rag.x.every(Number.isFinite)');
    result.trace.interactions = interactions;
  }
  const errors = g.errors.filter(e => !e.includes('tobacconists placed'));
  const report = { metrics, trace:result.trace, errors };
  writeFileSync(join(dir,'benchmark.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
  if (errors.length || !result.trace.finite || !result.trace.photo || !result.trace.recoveredFinite || !result.trace.recoveredEventually || result.trace.walked < .3 || result.trace.fall !== 'fall' || process.env.INTERACTIONS === '1' && (!result.trace.interactions?.drink || !result.trace.interactions?.sit || !result.trace.interactions?.vehicleContact || !['pram','bike','trolley'].every(k=>result.trace.interactions?.[k]?.finite && result.trace.interactions?.[k]?.poseFinite && result.trace.interactions?.[k]?.lock))) process.exitCode = 1;
} finally { await g.close(); }
