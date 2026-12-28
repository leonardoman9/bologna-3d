import assert from 'node:assert/strict';
import { CrowdLOD } from '../lib/crowd-lod.js';

const crowd = new CrowdLOD(2);
const a = crowd.acquire(), b = crowd.acquire();
assert.equal(crowd.acquire(), null);
a.x = 16; a.z = 0;
b.x = 8; b.z = 0;
crowd.rebuild();
assert.equal(crowd.raycast(0, 1, 0, 1, 0, 0, 120).actor, b);
assert.equal(crowd.raycast(0, 3, 0, 1, 0, 0, 120).actor, null);
assert.equal(crowd.raycast(0, 1, 0, 1, 0, 0, 5).actor, null);
assert.equal(crowd.release(b), true);
assert.equal(crowd.release(b), false);
assert.equal(crowd.raycast(0, 1, 0, 1, 0, 0, 120).actor, a);
assert.equal(crowd.acquire(), b);
assert.equal(b.generation, 2);
console.log('Crowd LOD spatial index: OK');

// A released slot can be reused before the next simulation tick: no stale chains or duplicates.
b.x = -9; b.z = -9; crowd.update(b);
assert.equal(crowd.raycast(-20,1,-9,1,0,0,20).actor,b);
assert.equal(crowd.raycast(0,1,0,1,0,0,30).actor,a);
const near = [];
assert.deepEqual(crowd.nearby(-9,-9,1,near),[b]);
for (let i=0;i<1000;i++) {
  crowd.release(b); assert.equal(crowd.acquire(),b);
  b.x = i%2 ? 8 : -8; b.z=0; crowd.update(b);
  assert.equal(crowd.nearby(b.x,0,.1,near).length,1);
}
assert.equal(crowd.count,2);
assert.equal(crowd.raycast(0,4,0,0,-1,0,10).actor,null);
b.x=0; b.z=0; b.y=-5; crowd.update(b);
assert.equal(crowd.raycast(-2,1,0,1,0,0,4).actor,null);
assert.equal(crowd.raycast(-2,-4,0,1,0,0,4).actor,b);
console.log('Crowd LOD reuse, vertical separation and bounded queries: OK');

// Real game integration, including the reserved full-pedestrian slots.
if (process.env.UNIT_ONLY !== '1') {
  const { spawn } = await import('node:child_process');
  const { createServer } = await import('node:net');
  const { open } = await import('./chrome.mjs');
  const { writeFileSync } = await import('node:fs');
  const port = await new Promise(resolve => { const s = createServer().listen(0,'127.0.0.1',()=>{const p=s.address().port;s.close(()=>resolve(p));}); });
  const server = spawn('python3',['tools/serve.py'],{env:{...process.env,PORT:port},stdio:'ignore'});
  let browser;
  try {
    await new Promise(resolve=>setTimeout(resolve,800));
    browser = await open(`http://127.0.0.1:${port}/play/?modo=prova&crowdlod=200`,{size:'900,600'});
    await browser.until('bologna?.bootDone && bologna.people?.lightStats.active >= 100',180000);
    const result = await browser.evaluate(`(()=>{
      const b=bologna, people=b.people; b.frozen=true;
      const a=people.lightActors.find(a=>a.active && a.fade>.9);
      if(!a) return {error:'no visible-ready actor'};
      const old={x:a.x,z:a.z,yaw:a.yaw,phase:a.phase,outfit:a.outfit,fade:a.fade};
      const ray=people.lightRaycast(a.x,a.y+.9,a.z,0,1,0,1);
      const exact=ray?.actor===a;
      const fills=[]; let p;
      while((p=people.take(4,{script:1,plain:1,age:1}))) fills.push(p);
      const promoted=people.promoteLight(a);
      const same=!!promoted && Object.keys(old).every(k=>promoted[k]===old[k]);
      const unique=!!promoted && !a.active && people.list.filter(p=>p===promoted).length===1;
      for(const q of fills) people.drop(q);
      if(promoted) people.hurt(promoted,110,1,0,1,'bullet');
      return {exact,same,unique,physical:!!promoted?.dead,reserved:!!promoted,active:people.lightStats.active};
    })()`);
    console.log('Crowd LOD browser:',result);
    for (const k of ['exact','same','unique','physical','reserved']) assert.equal(result[k],true,k);
    const shot=await browser.send('Page.captureScreenshot',{format:'png'});
    writeFileSync('piani/perf/crowd-lod.png',Buffer.from(shot.data,'base64'));
    assert.deepEqual(browser.errors.filter(e=>!/tobacconists placed/.test(e)),[]);
  } finally { await browser?.close(); server.kill(); }
}
