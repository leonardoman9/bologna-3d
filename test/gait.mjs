import assert from 'node:assert/strict';
import { solveGrip } from '../lib/people-ik.js';
import { gaitFoot, gaitAngles, gaitBob, gaitStride, gaitUpper, smooth, writeGait } from '../lib/people-gait.js';
const a = new Float32Array(3), b = new Float32Array(3), upper = new Float32Array(2);
for (const speed of [.1, .8, 1.4, 2.2, 3.6, 5.2, 9.5]) {
  const run = smooth(1.9,2.6,speed), cycle = gaitStride(speed);
  const stance = (.61 + (.36-.61)*run) * (1-.4*smooth(2.5,4.8,cycle));
  gaitFoot(stance*.25,cycle,run,a); gaitFoot(stance*.45,cycle,run,b);
  assert.ok(Math.abs((a[0]-b[0])-cycle*stance*.2)<1e-5, `plant displacement at ${speed}`);
  assert.ok(Math.abs(a[1]-.085)<1e-5 && Math.abs(b[1]-.085)<1e-5, `flat sole at ${speed}`);
  for (const phase of [0,.001,.1,.3,.5,.9,.999,1]) {
    gaitFoot(phase,cycle,run,a); gaitFoot(phase+1,cycle,run,b);
    for (let i=0;i<3;i++) assert.ok(Math.abs(a[i]-b[i])<1e-5, `loop at ${speed}`);
    gaitAngles(phase,cycle,run,.9+gaitBob(phase,cycle,run,1),a,-.24);
    gaitUpper(phase,cycle,run,upper);
    assert.ok([...a,...upper].every(Number.isFinite), `finite pose at ${speed}`);
    const row = new Float32Array(72); row[4]=phase; row[5]=1; row[6]=cycle; row[10]=run; row[59]=128*256+128;
    writeGait(row,0,a,upper);
    assert.ok(row.every(Number.isFinite), 'GPU row is finite');
  }
}
for (const target of [[0,-.3,-.4],[.16,-.35,-.3],[-.35,-.3,-.25],[0,-.55,.18]]) {
  for (const side of [-1,1]) {
    const [pitch,out,twist,elbow] = solveGrip(...target,side,1,new Float32Array(4));
    const v = [-Math.sin(twist)*Math.sin(elbow)*.315, -.30-Math.cos(elbow)*.315, -Math.cos(twist)*Math.sin(elbow)*.315];
    const c=Math.cos(side*out), s=Math.sin(side*out), x=c*v[0]-s*v[1], y=s*v[0]+c*v[1];
    const reached = [x, Math.cos(pitch)*y-Math.sin(pitch)*v[2], Math.sin(pitch)*y+Math.cos(pitch)*v[2]];
    assert.ok(Math.hypot(...reached.map((v,i)=>v-target[i]))<1e-5,'grip reaches the target');
  }
}
console.log('ok: grounded stance, periodic cycles, gait IK, mocap rows and grip targets');
