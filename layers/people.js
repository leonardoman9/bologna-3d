import { DailyRhythm, schoolHours } from '../lib/daily-rhythm.js';
// Pedestrians: they live on the walking network around the player (lib/crowd-nav.js), as many as the place and the hour
// call for (lib/crowd-density.js), and are drawn by lib/people-view.js. Vehicles belong to other layers; we meet them in ctx.movers.
import { asPlayer, asCharacter, characterOutfit } from '../lib/people-avatars.js';
import { Nav, isCar, roadWidth, cuts } from '../lib/crowd-nav.js';
import { prewarm } from '../lib/prewarm.js';
import { CrowdLOD } from '../lib/crowd-lod.js';
import { Density } from '../lib/crowd-density.js';
import { hotspotWeight } from '../lib/hotspots.js';
import { PeopleView, ROW } from '../lib/people-view.js';
import { PeopleLod, canTrim } from '../lib/people-lod.js';
import { aimRider, unhorse } from '../lib/rider-punch.js';
import { POSE, P0, NP, K, gesture, wallStep } from '../lib/people-pose.js';
import { PART } from '../lib/people-body.js';
import { dress } from '../lib/people-look.js';
import { Props } from '../lib/people-props.js';
import { Dropped, DROPPABLE } from '../lib/dropped.js';
import { umbrellaColor } from '../lib/umbrella-geo.js';
import { Ragdolls } from '../lib/ragdoll.js';
import * as standUp from '../lib/getup.js';
import * as alight from '../lib/alight.js';
import { HitReactions } from '../lib/hit-react.js';
import { MOVES } from '../lib/fp-fight.js';
import { OUTFITS, JOINTS } from '../lib/people-body.js';
import { Solids, isVehicle, onBox } from '../lib/people-phys.js';
import { offPits } from '../lib/pits.js';
import { inside } from '../lib/geo.js';
import { getTracks } from '../lib/tracks.js';
import { peopleLimit, movingPeopleMin } from '../lib/density.js';
import { Blood } from '../lib/blood.js';
import { Health } from '../lib/people-health.js';
import { onGore } from '../lib/gore.js';
import { spared, isChild } from '../lib/protection.js';
import { SEVERED } from '../lib/ragdoll.js';
import { Limbs, PIECES } from '../lib/limbs.js';
const MAX = 900, RANGE = 150, FAR = 172, HG = 4096, HC = 3;       // rows, crowd radius, removal distance, neighbour hash (walkers per quality and density live in lib/density.js)
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, smooth = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const wrap = a => { while (a > Math.PI) a -= 6.283185307; while (a < -Math.PI) a += 6.283185307; return a; };
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);       // yaw 0 looks north (-z)
const GAP = 2.6, CLUMP = 6;       // open ground kept between two companies (m); no more than this many shoulder to shoulder
const G = 9.81, VMAX = 10, air = p => p.y > 0 || p.fy > 0;       // fastest a person is ever thrown (m/s)
const CROWD_CURVE = [.3, .6, 1];
const SIGHTS = [[15, 58, 52, 14], [-27, -52, 26, 3], [299, -55, 62, 5], [330, 120, 40, 14]];       // worth a photo: San Petronio, Neptune, Two Towers, Santo Stefano: x, z, from how far, how near

export async function add(ctx) {
  const lightTarget = Math.round(Math.max(0, Math.min(400, Number(new URLSearchParams(location.search).get('crowdlod') ?? 300)))) || 0;
  const capacity = MAX + lightTarget;
  const { geo, movers, bus } = ctx, info = await ctx.json('crowd'), places = await ctx.json('daily-places').catch(() => []), rhythm = new DailyRhythm(places), nav = new Nav(ctx, info.cross), dens = new Density(info, rhythm), view = new PeopleView(ctx, capacity + lightTarget + PIECES[2]), under = view.twin(2, 815), props = new Props(ctx, view.group), tracks = await getTracks(ctx);
  ctx.dailyRhythm = rhythm;
  const data = view.data, STR = view.stride, R = Math.random, ring = ctx.city.ring;
  const shops = new Map(); for (let i = 0; i < info.shops.length; i += 3) { const x = info.shops[i] / 10, z = info.shops[i+1] / 10, k = Math.floor(x / 12) * 8192 + Math.floor(z / 12); shops.set(k, info.shops[i+2]); }
  info.d = info.cross = info.shops = null;
  // ---- the pool
  const pool = Array.from({ length: capacity }, (_, id) => ({ id, stride: STR, row: data.subarray(id * STR, id * STR + STR), pose: data.subarray(id * STR + P0, id * STR + P0 + NP), kind: 'ped', hw: .24, hl: .2, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, on: false, avx: 0, avz: 0, lodT: 2, visT: -1e9, bid: 0, layer: false }));
  for (const p of pool) p.ref = p; const free = pool.slice(0, MAX).map(p => p.id).reverse(), reserve = pool.slice(MAX).map(p => p.id).reverse(), act = [], veh = [], tgt = new Float32Array(NP);
  const light = new CrowdLOD(lightTarget), lightNear = [], lightOptions = { plain: 1, age: 1 };
  for (const a of light.actors) {
    a.slot = capacity + a.id;
    a.stride = STR;
    a.row = data.subarray(a.slot * STR, (a.slot + 1) * STR);
    a.pose = a.row.subarray(P0, P0 + NP);
  }
  let lightClock = 0;
  function transferable(p) {
    return removable(p) && p.lodUntil <= clock && p.state === 'walk' && p.hp >= 100 && !p.dead && !p.fleeT && !p.group && !p.prop && !p.brolly && !p.home && !p.layer && !p.talkName && !p.rag && !p.lost?.length && p.link && !p.link.x && !p.link.a.dead && !p.link.b.dead;
  }
  function demoteLight(p) {
    if (!lightTarget || !transferable(p) || Math.hypot(p.x-ctx.focus.x,p.z-ctx.focus.z) <= 75 || !hiddenAt(p.x,p.z)) return false;
    const u=(p.x-p.link.a.x)*p.link.dx+(p.z-p.link.a.z)*p.link.dz;
    if (u < 0 || u > p.link.len) return false;
    for (const q of act) if (q.lead === p) return false;
    if (light.count >= lightTarget) {
      let far = null, distance = 155;
      for (const q of light.actors) {
        if (!q.active || inView(q.x,q.z)) continue;
        const d = Math.hypot(q.x-ctx.focus.x,q.z-ctx.focus.z);
        if (d > distance) { far=q; distance=d; }
      }
      if (!far) return false;
      light.release(far);
    }
    const a = light.acquire(); if (!a) return false;
    dressAs(a,p); a.job = p.job; a.carry = p.carry; a.why = p.why;
    a.link = p.link; a.edgeNext=null; a.u = u;
    a.lat = ((p.z-a.link.a.z)*a.link.dx-(p.x-a.link.a.x)*a.link.dz);
    a.x=p.x; a.z=p.z; a.y=geo.height(p.x,p.z)+(p.fl||0); a.floor=p.fl||0; a.floorTo=a.floor; a.yTo=a.y;
    a.radius=.32*a.scale; a.height=1.8*a.scale; a.yaw=p.yaw; a.speed=p.v0; a.phase=p.phase; a.fade=p.fade; a.pose.set(p.pose); a.C=p.C||.9; a.walkA=p.walkA;
    light.update(a); drop(p); lightStats.demoted++; return true;
  }
  function wakeVehicle(v,s,hx,hz,r,mine) {
    if (!light.count) return;
    for (const a of light.nearby(v.x,v.z,r,lightNear)) {
      const dx=a.x-v.x,dz=a.z-v.z,along=dx*hx+dz*hz,side=Math.abs(dx*hz-dz*hx);
      if (along < -v.hl || along > r || side >= v.hw+(mine?.75:.45) || geo.apart?.(a,v)) continue;
      if (Math.abs(a.floor-(geo.vfloor?.(v.ref?.t?v.ref:v,v.x,v.z)||0))>1.8 || nav.blocked(v.x,v.z,a.x,a.z)) continue;
      const p=promoteLight(a);
      if (!p) continue;
      if (s*s >= 5 && side < v.hw+.22 && along < v.hl+.25) {
        if (mine) scare(9);
        hitByVehicle(p,v.vx,v.vz);
      } else if (along < v.hl+Math.max(s*.8,2)) dodge(p,v.vx,v.vz,v.x,v.z,s*s<5);
    }
  }
  function wakeLight(x,z,r,y) {
    if (!lightTarget) return;
    for (const a of light.nearby(x,z,r,lightNear)) {
      if (y !== undefined && (y < a.floor-.35 || y > a.floor+2.2)) continue;
      if (nav.blocked(x,z,a.x,a.z)) continue;
      promoteLight(a);
    }
  }
  const lightStats = { active: 0, drawn: 0, promoted: 0, demoted: 0, saturated: 0 };
  function lightDress(a, why) {
    const id = a.id;
    a.id = a.slot;
    try { dress(a, data, R, why, hour, lightOptions); }
    finally { a.id = id; }
    a.pose.set(walkPose(a));
    a.speed = a.v0;
    a.phase = R();
    a.fade = 0;
    a.why = why;
  }
  function promoteLight(a) {
    if (!a?.active) return null;
    let candidate = null;
    if (crowd >= peopleLimit(ctx) || !free.length) {
      for (const p of act) {
        if (!transferable(p) || Math.hypot(p.x-ctx.focus.x,p.z-ctx.focus.z) <= 75 || !hiddenAt(p.x,p.z)) continue;
        candidate = p; break;
      }
      if (!free.length && !reserve.length && candidate) {
        if (!demoteLight(candidate)) drop(candidate);
        candidate = null;
      }
    }
    const p = take(a.why, lightOptions);
    if (!p) { lightStats.saturated++; return null; }
    dressAs(p, a);
    p.v0 = a.speed; p.job=a.job; p.carry=a.carry; p.prop=null; p.lat=a.lat/(a.link.c||1);
    start(p, a.link.a, a.link);
    place(p, a.x, a.z, a.yaw);
    p.phase = a.phase; p.lodUntil=clock+5; p.lodOrigin=true;
    p.pose.set(a.pose);
    p.fade = a.fade;
    p.walkA = a.walkA; p.C=a.C; p.fl=a.floor; p.sp=a.speed;
    p.vx = a.link.dx * a.speed;
    p.vz = a.link.dz * a.speed;
    light.release(a); link(p);
    if (candidate) demoteLight(candidate);
    lightStats.promoted++;
    return p;
  }
  function advanceLight(dt, total) {
    if (!lightTarget) return;
    const f = ctx.focus;
    const target = Math.min(lightTarget, free.length + reserve.length);
    for (const a of light.actors) {
      if (!a.active) continue;
      const distance = Math.hypot(a.x - f.x, a.z - f.z);
      if (distance < 60) { promoteLight(a); continue; }
      if (distance > 200) {
        light.release(a);
        continue;
      }
      a.fade = Math.min(1, a.fade + dt * 1.5);
      if (a.link.a.dead || a.link.b.dead) { if (hiddenAt(a.x,a.z)) light.release(a); else promoteLight(a); continue; }
      a.phase = (a.phase + dt * a.speed / a.scale / a.C) % 1;
      a.u += dt * a.speed;
      if (a.u >= a.link.len && a.edgeNext && !a.edgeNext.b.dead) {
        a.u = Math.min(a.edgeNext.len, a.u-a.link.len); a.link=a.edgeNext; a.edgeNext=null; a.lat=0;
      }
      a.u = Math.min(a.link.len,a.u);
      a.lat *= Math.max(0,1-dt*2);
      a.yaw += wrap(yawTo(a.link.dx,a.link.dz)-a.yaw)*Math.min(1,dt*6);
      a.x = a.link.a.x + a.link.dx * a.u - a.link.dz*a.lat;
      a.z = a.link.a.z + a.link.dz * a.u + a.link.dx*a.lat;
      a.floor += (a.floorTo-a.floor)*Math.min(1,dt*8); a.y += (a.yTo-a.y)*Math.min(1,dt*8);
      light.update(a);
    }
    lightClock += dt;
    if (lightClock >= .25) {
      lightClock %= .25;
      for (const a of light.actors) {
        if (!a.active) continue;
        if (!a.edgeNext || a.edgeNext.b.dead) {
          const n = a.link.b;
          let next = null, weight=0;
          for (const l of n.L) {
            if (l.x || l.b.dead || l.b === a.link.a) continue;
            const turn=l.dx*a.link.dx+l.dz*a.link.dz;
            const w=(1.1+turn)**2*(.5+Math.sqrt(Math.max(0,l.b.d||0)));
            weight+=w; if(R()*weight<w) next=l;
          }
          if (!next) for (const l of n.L) if (!l.x && !l.b.dead) { next = l; break; }
          if (!next) for (const l of n.L) if (!l.b.dead) { next=l; break; }
          if (!next && hiddenAt(a.x,a.z)) { light.release(a); continue; }
          a.edgeNext=next;
        }
        a.floorTo = geo.floor?.(a.x,a.z)||0; a.yTo = geo.height(a.x,a.z)+a.floorTo;
      }
    } else return;
    let transfers=4;
    for (let i=act.length-1;i>=0 && transfers;i--) {
      const p=act[i];
      if (p.lodOrigin && demoteLight(p)) transfers--;
    }
    for (let k = 0; k < 80 && light.count < target; k++) {
      const n = choose(total);
      if (!n || !n.L.length || !nav.connected(n)) continue;
      const distance = Math.hypot(n.x - f.x, n.z - f.z);
      if (distance < 80 || distance > 155 || !hiddenAt(n.x, n.z)) continue;
      const l = n.L[Math.floor(R() * n.L.length)];
      if (l.x || l.b.dead || tracks.blocked(n.x,n.z,.3) || around(n.x,n.z,.7) || light.nearby(n.x,n.z,.8,lightNear).length) continue;
      const a = light.acquire();
      if (!a) break;
      lightDress(a, dens.kind(n.x, n.z, R()));
      a.link = l; a.edgeNext=null; a.u = 0; a.lat=0; a.x = n.x; a.z = n.z; a.C=.52+.55*a.speed/a.scale; a.walkA=1;
      a.floor = a.floorTo = geo.floor?.(a.x,a.z)||0; a.y = a.yTo = geo.height(a.x,a.z)+a.floor;
      a.yaw = yawTo(l.dx, l.dz); a.radius=.32*a.scale; a.height=1.8*a.scale;
      light.update(a);
    }
    lightStats.active = light.count;
  }
  function drawLight() {
    lightStats.drawn = 0;
    for (const a of light.actors) {
      if (!a.active || !inView(a.x, a.z)) continue;
      const distance=Math.hypot(a.x-cam.x,a.z-cam.z); if(distance>=195) continue;
      const r = a.row;
      r[0] = a.x - ox; r[1] = a.floor; r[ROW.floor]=a.floor;
      r[2] = a.z - oz; r[3] = a.yaw; r[4] = a.phase;
      r[5] = a.walkA; r[6] = a.C; r[10] = 0; r[11] = Math.min(a.fade,smooth(195,160,distance));
      r[ROW.ground] = a.y;
      view.draw(a.slot, a.outfit, 2, false);
      lightStats.drawn++;
    }
  }
  let stamp = 1, birth = 0; const head = new Int32Array(HG).fill(-1), nextP = new Int32Array(capacity), hash = (x, z) => ((Math.floor(x / HC) * 73856093) ^ (Math.floor(z / HC) * 19349663)) & (HG - 1);
  let rhythmSync = 0, busy = false, hour = -1, frame = 0, clock = 0, want = 0, lastX = 1e9, lastZ = 1e9, fresh = 0, crowd = 0, ox = 0, oz = 0, fwdX = 0, fwdZ = -1, cosFov = .5, high = false, vehT = 0;
  // Viewer motion, smoothed from the focus; the walking network and new walkers lean towards where it is heading.
  let mvx = 0, mvz = 0, speed = 0, moving = 0, dirX = 0, dirZ = 0;
  const metrics = { count: 0, want: 0, drawn: 0, ahead: 0, near: 0, speed: 0, moving: 0, chunks: 0, ready: 0, spawned: 0 };
  const stats = { stuck: 0, turned: 0, knocked: 0, dodged: 0, spawned: 0, punched: 0, struck: 0, killed: 0 };
  const solids = new Solids(ctx, veh), dolls = new Ragdolls(ctx, veh), near = [];
  // How many ordinary crowd members stand in each 100 m walking chunk (same chunk keys as lib/crowd-nav.js):
  // filling keeps every chunk under a share of the wanted crowd, so a lively street cannot swallow everybody.
  const chunkCount = new Map(), chunkKey = (x, z) => Math.floor(x / 100) * 4096 + Math.floor(z / 100);
  const reactions = new HitReactions(ctx, dolls);
  const blood = new Blood(ctx);
  const limbs = new Limbs(ctx, dolls, view.data, view.stride, capacity + lightTarget);      // severed pieces, on rows of their own
  // Fear is not automatic: people only panic for a while after real violence, reckless driving or vandalism by the player.
  let dangerT = 0; const scare = (t = 8) => { dangerT = Math.max(dangerT, t); };
  const playerVehicle = v => { if (v.ref === 'player') return true; const sec = ctx.transit?.driving?.sec; if (!sec) return false; for (let i = 0; i < sec.length; i++) if (sec[i].m === v) return true; return false; };

  function take(why, opt) {
    if (!free.length && !(opt === lightOptions && reserve.length)) return null; const p = pool[free.length ? free.pop() : reserve.pop()]; p.gen = (p.gen || 0) + 1; p.bid = ++birth; p.lodT = 2; p.visT = -1e9; p.freeze = p.hideIn = p.paceT = 0; p.dog = null; p.on = true; health.reset(p); p.immortal = false; p.brolly = false; p.opt = opt; p.reactive = false; p.student = false; p.school = null; p.schoolFlow = 0; p.lead = p.group = p.link = p.next = p.prev = p.face = p.seat = p.resolve = p.path = null; p.seed = R(); p.why = why; p.dog = null; p.way = 0; p.roll = 0; p.jolt = 0; p.flinch = 0; p.react = null; p.row[58] = 0; p.daze = 0; p.struck = false; p.blows = 0; p.blowAt = -99; p.poseMix = null; p.fleeT = 0; p.angry = null; p.ejected = false; p.double = p.quick = false; p.fallYaw = undefined; p.wantYaw = null; p.lockPose = false; p.partner = false; p.play = false; p.turning = false; p.fy = undefined; p.sipT = undefined; p.up = null; p.over = null; p.state = 'walk'; p.mode = null; p.home = p.ghost = p.back = null; p.t = 0; p.hold = 0; p.go = false; p.lat = clamp(.45 + (R() - .5) * 1.2, -.9, .95);
    p.own = null; p.deep = false; p.place = p.gone = null; p.cut = p.spurts = 0; p.held = false; p.alight = null; p.posed = false; p.phase = R(); p.walkA = 0; p.vx = p.vz = p.avx = p.avz = 0; p.y = 0; p.fade = 0; p.fadeTo = 1; p.fadeV = 1.2; p.owed = 0; p.lookT = 0; p.look = null; p.hurry = 0; p.gest = 0; p.stuckT = 0; p.sx = p.sz = 1e9; p.stuckN = 0; p.goalX = p.goalZ = 0; p.brake = 1; p.tick = p.id & 3; p.script = false; p.hidden = false; p.spin = 0; p.base = POSE.stand; p.actor = null; p.mission = false; p.idleN = 0; p.phoneT = 0; p.sp = 0; p.blend = 7; p.placed = false; p.chunk = 0; p.layer = false; p.fromVehicle = false; p.talkName = null; p.lodUntil=0; p.lodOrigin=false;
    dress(p, data, R, why, hour, opt); p.pose.set(POSE.stand); p.crowd = !opt?.script; if (p.crowd) crowd++; act.push(p); p.ai = act.length - 1; stats.spawned++; return p;
  }
  function moveChunk(p, x, z, keep) {
    if (!p.crowd || !p.on) { p.placed = false; return; }
    if (p.placed) { const old = chunkCount.get(p.chunk) || 0; chunkCount.set(p.chunk, Math.max(0, old - 1)); }
    if (!keep) { p.placed = false; return; }
    p.chunk = chunkKey(x, z); p.placed = true; chunkCount.set(p.chunk, (chunkCount.get(p.chunk) || 0) + 1);
  }
  function place(p, x, z, yaw) { p.x = x; p.z = z; p.yaw = yaw; p.fl = undefined; moveChunk(p, x, z, true); movers.add(p); if (geo.height) ground(p); }
  // the ground under somebody: the city's, or their own for those below the street or aboard a train
  const floorOf = (p, x, z) => p.own?.floor ? p.own.floor(x, z, p) : p.state === 'fall' && p.fl !== undefined ? dolls.floorAt(p, x, z, p.fl + .1, !!geo.floorFor) : geo.floorFor ? geo.floorFor(p, x, z) : geo.floor?.(x, z) || 0;
  function ground(p) { const x = p.x, z = p.z, g = geo.height(x, z), h = g + (floorOf(p, x, z) || 0), flat = h - g; p.row[ROW.ground] = h; p.row[ROW.slopeX] = (flat ? geo.height(x + 1, z) - g : (geo.height(x + 1, z) + (floorOf(p, x + 1, z) || 0)) - h); p.row[ROW.slopeZ] = (flat ? geo.height(x, z + 1) - g : (geo.height(x, z + 1) + (floorOf(p, x, z + 1) || 0)) - h); }
  // Steps and raised floors: feet stand on the highest tread under them, never inside it; going up or down is smoothed (who lies
  // down rests on what is under their hips)
  function rise(p, dt) { const s = -Math.sin(p.yaw) * .2, c = -Math.cos(p.yaw) * .2, f = p.state === 'fall' ? floorOf(p, p.x, p.z) : Math.max(floorOf(p, p.x, p.z), floorOf(p, p.x + s, p.z + c), floorOf(p, p.x - s, p.z - c)); p.fl = p.fl === undefined || Math.abs(f - p.fl) > .9 ? f : p.fl + (f - p.fl) * Math.min(1, dt * 11); if (Math.abs(f - p.fl) < .002) p.fl = f; }
  const leaveSeat = p => { if (p.seat) { p.seat.sitters &= ~p.seatSide; p.seat = null; } };
  function drop(p) {
    dolls?.stop(p); p.held = false; health.forget(p); if (p.own) { const f = p.own; p.own = null; p.deep = false; f.out?.(false); } if (p.gone) { p.gone(false); p.gone = null; } for (const l of p.lost || []) if (l.part || l.it) l.it.age = Math.max(l.it.age, 1); p.lost = null; p.noBrolly = false;
    if (!p.on) return; moveChunk(p, 0, 0, false); p.on = false; p.home = null; movers.remove(p); if (p.crowd) crowd--; (p.id < MAX ? free : reserve).push(p.id); const q = act.pop(); if (q !== p) { act[p.ai] = q; q.ai = p.ai; } leaveSeat(p); p.resolve?.(); p.resolve = null;
    let heir = null; for (const f of act) if (f.lead === p) { if (!heir) { heir = f; f.lead = null; if (f.state === 'follow') { f.link = p.link; f.prev = null; f.next = null; f.state = 'walk'; f.v0 = p.v0; } } else f.lead = heir; }
    if (p.group) { p.group.n--; if (p.group.talker === p) p.group.talker = null; }
  }
  // ---- what people do
  function standFor(p, t, mode) { p.state = 'idle'; p.t = t; p.mode = mode; p.gest = 0; const r = R();
    p.base = mode === 'phone' ? POSE.phone : mode === 'photo' ? POSE.photo : mode === 'call' ? POSE.call : p.job === 'behind' ? POSE.behind : p.job === 'cane' ? POSE.cane : p.prop ? walkPose(p) : p.carry ? POSE.hipL : r < .26 ? POSE.hipL : r < .52 ? POSE.hipR : r < .68 && p.oname !== 'dress' ? POSE.pockets : r < .82 ? POSE.crossed : POSE.stand; if (mode === 'look' || mode === 'window') p.gest = 4; }
  const walkPose = p => p.prop === 'pram' ? POSE.push : p.prop === 'bike' ? POSE.bike : p.prop === 'trolley' ? POSE.pull : p.prop === 'dog' ? POSE.lead : p.job === 'cane' ? POSE.cane : p.job === 'behind' ? POSE.behind : p.phoneT > 0 ? POSE.phone : p.carry ? POSE.carry : POSE.stand;
  const wall = { x: 0, z: 0 };
  function pause(p, n) {                              // reached a point: a reason to stop here?
    if (p.state === 'walk' && ctx.weather?.rain > .3 && R() < .07 && ctx.weather.covered(p.x, p.z)) { standFor(p, 8 + R() * 25, 'look'); return; }      // waiting for it to stop
    if (p.state !== 'walk' || p.v0 > 2 || n.c < .55 || n.t === 5 || n.t === 3 || p.link?.x || around(n.x, n.z, 3) > 2) return; const r = R();      // (nobody stops where others already are)
    for (const s of SIGHTS) { const d = Math.hypot(n.x - s[0], n.z - s[1]); if (d < s[2] && d > s[3] && p.why === 4 && r < .10) { standFor(p, 5 + R() * 9, R() < .62 && p.age === 1 ? 'photo' : 'look'); if (p.base === POSE.photo) flag(p, PART.phone, 1); p.face = [s[0], s[1]]; return; } }
    const shop = shops.get(Math.floor(n.x / 12) * 8192 + Math.floor(n.z / 12));
    if (shop !== undefined && hour > 9 && hour < 20 && r < (p.why === 0 ? .09 : .03) && nav.toWall(p.x, p.z, 2.8, wall)) { standFor(p, 5 + R() * 12, 'window'); p.face = [wall.x, wall.z]; return; }
    if (r > .992 && !p.prop && p.age === 1) { standFor(p, 7 + R() * 16, 'phone'); flag(p, PART.phone, 1); p.face = null; }
  }
  function flag(p, part, on) { const b = 1 << (part - 1); p.flags = on ? p.flags | b : p.flags & ~b; p.row[ROW.flags] = p.flags; }
  function pick(p, l) {                               // where to go from l.b: mostly straight on, towards livelier places
    const L = l.b.L; let best = null, sum = 0; const need = p.partner ? .3 : 0; if (p.school && schoolHours(hour) && p.fleeT <= 0) { const dx = (p.school.x - p.x) * p.schoolFlow, dz = (p.school.z - p.z) * p.schoolFlow, d = Math.hypot(dx, dz) || 1; p.goalX = dx/d; p.goalZ = dz/d; } else if (R() < .05) { const a = R() * 6.28; p.goalX = Math.cos(a); p.goalZ = Math.sin(a); }
    for (let i = 0; i < L.length; i++) { const q = L[i]; if (q.b === l.a || q.b.dead) continue; const c = p.fleeT > 0 ? q.dx * p.fx + q.dz * p.fz : q.dx * p.goalX + q.dz * p.goalZ, turn = q.dx * l.dx + q.dz * l.dz; if (turn < -.75 && L.length > 2) continue;
      let w = Math.exp(3.2 * c + 1.2 * turn) * (q.x ? .30 : 1) * (q.b.t === 3 ? .45 : 1) * (.6 + Math.sqrt(q.b.d * 4)) * (q.c < need ? .4 : 1) * (q.b.L.length < 2 ? .05 : 1); if (p.why === 5 && q.b.t === 0) w *= .4; if (ctx.weather?.rain > .15 && ctx.weather.covered(q.b.x, q.b.z)) w *= 4;       // out of the rain, under the porticoes
      sum += w; if (R() * sum < w) best = q; }
    if (!best) for (let i = 0; i < L.length; i++) if (L[i].b === l.a) best = L[i]; return best;
  }
  function start(p, n, l) { p.link = l || n.L[Math.floor(R() * n.L.length)]; p.next = null; p.prev = null; p.go = false; p.hold = 0; p.goalX = p.link.dx; p.goalZ = p.link.dz; p.state = 'walk'; p.mode = null; p.base = walkPose(p); p.gest = 0; }
  function rejoin(p) {                                // back to the network after standing, jumping or falling somewhere off it
    if (p.own) { p.state = 'idle'; p.t = 1e9; p.base = p.idle === POSE.carry ? p.idle : POSE.stand; p.lockPose = false; p.gest = 0; p.wantYaw = null; p.face = null; return; }      // (no network below the street or in a train: they stay)
    if (p.lost?.length && p.state !== 'fetch' && p.state !== 'fall' && !p.script && !(p.fleeT > 0) && !p.dead) { p.state = 'fetch'; p.t = 0; p.bend = 0; p.wantYaw = null; return; }
    let b = null, bd = 14; nav.at(p.x, p.z, 14, n => { if (!n.L.length) return; const d = Math.hypot(n.x - p.x, n.z - p.z); if (d < bd && !nav.blocked(p.x, p.z, n.x, n.z)) { bd = d; b = n; } });
    if (!b) { p.state = 'idle'; p.t = 3; p.base = POSE.stand; return; } p.state = 'rejoin'; p.node = b; p.t = 12; p.base = walkPose(p); p.gest = 0;
  }
  function safe(p, l) {                               // may this road be crossed now?
    if (l.x && ctx.signals?.canWalk) { const need = l.len / Math.max(.8, p.v0) + 1.5; if (ctx.signals.canWalk(l.mx, l.mz, need) === false) return false; } const T0 = l.len / Math.max(.8, p.v0) + 1.4;
    for (let i = 0; i < veh.length; i++) { const v = veh[i], dx = l.mx - v.x, dz = l.mz - v.z, d2 = dx*dx + dz*dz, s2 = v.vx*v.vx + v.vz*v.vz; if (d2 > 3600) continue; if (s2 < .36) { if (d2 < 4) return false; continue; } const t = (dx*v.vx + dz*v.vz) / s2; if (t < -.6 || t > T0) continue; const ex = dx - v.vx*t, ez = dz - v.vz*t; if (ex*ex + ez*ez < (3 + l.len*.25) ** 2) return false; } return true;
  }
  const segD = (l, x, z) => { const u = clamp((x - l.a.x) * l.dx + (z - l.a.z) * l.dz, 0, l.len); return Math.hypot(x - l.a.x - l.dx * u, z - l.a.z - l.dz * u); };
  function keep(p, l, n, m) {                         // stay inside the free strip of the link (or of the one before or after)
    const d = segD(l, p.x, p.z); if (d <= l.c || n && segD(n, p.x, p.z) <= n.c || m && !m.b.dead && segD(m, p.x, p.z) <= m.c) return; const u = clamp((p.x - l.a.x) * l.dx + (p.z - l.a.z) * l.dz, 0, l.len), cx = l.a.x + l.dx * u, cz = l.a.z + l.dz * u, k = l.c * .98 / d; p.x = cx + (p.x - cx) * k; p.z = cz + (p.z - cz) * k;
  }
  const hold = p => { const q = p.lead || p; keep(p, q.link, q.next && (!q.next.x || q.go) ? q.next : null, q.prev); };      // companions stay on their leader's strip
  // What one person is avoiding, kept in a typed array: numbers captured by a closure would allocate on every write.
  const AV = new Float64Array(5);                      // push x, push z, braking, heading x, heading z
  function other(p, x, z, vx, vz, rad, w) {
    const rx = x - p.x, rz = z - p.z, d2 = rx*rx + rz*rz; if (d2 > 16 || d2 < 1e-6) return; const hx = AV[3], hz = AV[4], d = Math.sqrt(d2), wx = vx - p.vx, wz = vz - p.vz, w2 = wx*wx + wz*wz, f = (rx*hx + rz*hz) / d; if (f < -.2) return;
    const t = w2 > .01 ? clamp(-(rx*wx + rz*wz) / w2, 0, 2.6) : 0, mx = rx + wx*t, mz = rz + wz*t, miss = Math.hypot(mx, mz), sep = rad + .32; if (miss < sep && (t > 0 || d < sep + .2)) { let s = hx*mz - hz*mx; if (Math.abs(s) < .06) s = -.1; const k = w * (1 - t / 2.8) * (1 - miss / (sep + .05)) * 2.1, sg = s > 0 ? 1 : -1; AV[0] += hz * sg * k; AV[1] -= hx * sg * k; }
    if (f > .75 && d < rad + .75) AV[2] = Math.min(AV[2], clamp((d - rad - .12) / .6, 0, 1) + clamp((vx*hx + vz*hz) / 1.4, 0, .6));
  }
  function avoid(p, sp) {                             // look about two seconds ahead and lean out of the way in time
    AV[0] = AV[1] = 0; AV[2] = 1; AV[3] = sp > .05 ? p.vx / sp : -Math.sin(p.yaw); AV[4] = sp > .05 ? p.vz / sp : -Math.cos(p.yaw); const ci = Math.floor(p.x / HC), cj = Math.floor(p.z / HC);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let q = head[((i * 73856093) ^ (j * 19349663)) & (HG - 1)]; q >= 0; q = nextP[q]) { const o = pool[q]; if (o === p || o.y > 1 || o.lead === p || p.lead === o || p.lead && o.lead === p.lead) continue; if (o.state === 'chat' && o.group) other(p, o.group.x, o.group.z, 0, 0, o.group.r + .22, 1.7 / o.group.n); else other(p, o.x, o.z, o.vx, o.vz, o.prop === 'pram' || o.prop === 'bike' ? .6 : .34, 1); }
    if (ctx.mode === 'walk' && !ctx.driver) { const P = ctx.player; other(p, P.x, P.z, pvx, pvz, .45, 1.5); }
    for (let i = 0; i < veh.length; i++) { const v = veh[i], dx = p.x - v.x, dz = p.z - v.z; if (dx*dx + dz*dz > 90) continue; const s = Math.sin(v.yaw), c = Math.cos(v.yaw), lx = dx*c - dz*s, lz = -dx*s - dz*c, qx = clamp(lx, -v.hw, v.hw), qz = clamp(lz, -v.hl, v.hl), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez), vs = Math.hypot(v.vx, v.vz); if (d < .9 && vs < 2.5) { const k = (.9 - d) * 2.4 / (d || 1), wx = ex*k, wz = ez*k; AV[0] += wx*c - wz*s; AV[1] += -wx*s - wz*c; }
      // something on its way here: step out of its line early, each to their own side
      if (vs >= 1) { const hx = v.vx / vs, hz = v.vz / vs, al = dx*hx + dz*hz, side = hx*dz - hz*dx, off = v.hw + .9 - Math.abs(side); if (off > 0 && al > 0 && al < v.hl + vs*2.5) { const k = (side >= 0 ? off : -off) * 2.2; AV[0] -= hz*k; AV[1] += hx*k; } } }
    p.avx = AV[0]; p.avz = AV[1]; p.brake = AV[2];
  }
  function steer(p, wx, wz, dt, rate = 6) { const k = Math.min(1, dt * rate); p.vx += (wx - p.vx) * k; p.vz += (wz - p.vz) * k; p.x += p.vx * dt; p.z += p.vz * dt; }
  function walk(p, dt) {
    const l = p.link; if (!l || l.b.dead || l.a.dead) { if (dist2(p) > 900 || p.fade < .1) { drop(p); return; } p.link = null; return rejoin(p); }
    const t = (p.x - l.a.x) * l.dx + (p.z - l.a.z) * l.dz; let n = p.next; if (!n || n.b.dead) { n = p.next = pick(p, l); p.go = false; if (!n) return standFor(p, 4, 'look'); }
    if (p.freeze > 0) { frightened(p, dt); return; }
    if (p.hideIn > 0 && (p.hideIn -= dt) <= 0 && p.fleeT > 0) { p.freeze = 1.5 + R() * 2.5; p.cower = POSE.crouch; return; }
    // too many shoulder to shoulder: some hang back, some step out, so that the knot comes apart
    if (p.paceT > 0) p.paceT -= dt; else if ((frame + p.id & 31) === 0 && p.fleeT <= 0 && !p.school && around(p.x, p.z, 2.5) > CLUMP) { p.paceT = 4 + R() * 4; p.pace = R() < .5 ? .55 : 1.4; p.lat = R() * 1.7 - .85; }
    let v = p.paceT > 0 ? p.v0 * p.pace : p.v0; if (p.fleeT <= 0 && p.home) { p.base = walkPose(p); goHome(p); return; } if (p.fleeT > 0) { p.fleeT -= dt; v = p.fv; if (p.fleeT <= 0) p.base = walkPose(p); } else if (p.play && !l.x && R() < dt * .35) { p.fleeT = 2 + R() * 5; p.fv = 2.3 + p.seed; } else if (p.hurry > 0) {       // children in parks run about in bursts
      p.hurry -= dt; v = Math.max(v * 1.6, 2.2); }
    let stop = false; if (n.x && !p.go) { if (t > l.len - 1.6 && (p.tick & 3) === 0 && safe(p, n)) p.go = true; if (!p.go) { v = Math.min(v, Math.max(0, (l.len - .12 - t) * 1.6)); stop = v < .15; if (stop) { p.hold += dt; if (p.hold > 25 + p.seed * 20) { p.hold = 0; let alt = null; for (const q of l.b.L) if (!q.x && q.b !== l.a) alt = q; if (!alt) for (let i = 0; i < l.b.L.length; i++) { const q = l.b.L[i]; if (q.b === l.a) { alt = q; break; } } p.next = alt; return; } } } }
    if (l.x && p.fleeT <= 0) { v = Math.max(v, 1.25); if ((frame & 15) === (p.id & 15) && ctx.signals?.canWalk?.(l.mx, l.mz, 0) === false) p.hurry = .5; }   // light turned amber or red while crossing: hurry across
    if (!stop && t > l.len - Math.max(.3, Math.min(l.c, .9)) && (!n.x || p.go) && segD(n, p.x, p.z) <= n.c * .97) { p.prev = l; p.link = n; p.next = null; p.go = false; p.hold = 0; p.goalX = p.goalX * .8 + n.dx * .2; p.goalZ = p.goalZ * .8 + n.dz * .2; if (!l.x) pause(p, n.a); return; }
    const look = .8 + v * .55, tt = t + look, o = p.lat; let gx, gz; if (tt <= l.len || !p.go && n.x) { const u = Math.min(tt, l.len), c = l.c * o; gx = l.a.x + l.dx*u - l.dz*c; gz = l.a.z + l.dz*u + l.dx*c; } else { const u = Math.min(tt - l.len, n.len), c = n.c * o; gx = n.a.x + n.dx*u - n.dz*c; gz = n.a.z + n.dz*u + n.dx*c; }
    gx -= p.x; gz -= p.z; const g = Math.hypot(gx, gz) || 1; const av = Math.min(1, v); v *= l.x ? Math.max(.7, p.brake) : Math.max(p.fleeT > 0 ? .45 : .12, p.brake); let wx = gx/g*v + p.avx * av, wz = gz/g*v + p.avz * av; const wl = Math.hypot(wx, wz), m = Math.max(v, Math.min(.75, av)) * 1.12; if (wl > m) { wx *= m/wl; wz *= m/wl; } steer(p, wx, wz, dt); keep(p, l, !n.x || p.go ? n : null, p.prev);
    if ((p.stuckT += p.fleeT > 0 ? dt * 2 : dt) > 2.5) { p.stuckT = 0; const moved = Math.hypot(p.x - p.sx, p.z - p.sz); p.sx = p.x; p.sz = p.z; if (moved < .5 && !stop && v > .1 || moved < .15 && !stop) { stats.turned++; p.lat = R() * 1.6 - .8; if (++p.stuckN > 1) { for (const q of l.b.L) if (q.b === l.a) { p.link = q; p.prev = l; p.next = null; p.go = false; p.goalX = q.dx; p.goalZ = q.dz; } } if (p.stuckN > 5 && hiddenAt(p.x, p.z)) drop(p); } else if (!stop) p.stuckN = 0; }
  }
  // rooted to the spot: a start, arms over the head or ducked down, before (or in the middle of) running
  function frightened(p, dt) {
    p.freeze -= dt; p.fleeT = Math.max(p.fleeT - dt * .3, 1); p.vx = p.vz = 0; p.base = p.cower; p.gest = 0; if (p.lookT <= 0) watch(p, p.x - p.fx * 6, p.z - p.fz * 6, .6 + R());
    if (p.freeze <= 0) p.base = POSE.stand;
  }
  function follow(p, dt) {
    if (p.freeze > 0) { frightened(p, dt); return; } if (p.fleeT > 0) p.fleeT -= dt; const q = p.lead; if (!q || !q.on) { p.lead = null; return rejoin(p); } const l = q.link, sp = Math.hypot(q.vx, q.vz); if (q.state !== 'walk' && q.state !== 'idle' || !l) { p.state = 'idle'; p.t = 2; return; }
    if (sp > .3) { p.fhx = (p.fhx ?? l.dx) + (q.vx/sp - (p.fhx ?? l.dx)) * Math.min(1, dt*2.5); p.fhz = (p.fhz ?? l.dz) + (q.vz/sp - (p.fhz ?? l.dz)) * Math.min(1, dt*2.5); } const hx = p.fhx ?? l.dx, hz = p.fhz ?? l.dz, wide = l.c > .42 && !(l.x && l.c < .5), so = wide ? p.offS : p.offS * .3, bo = wide ? p.offB : -.75 + p.offB;
    const tx = q.x - hz*so + hx*bo, tz = q.z + hx*so + hz*bo, dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); let wx = q.vx + dx*1.5, wz = q.vz + dz*1.5; const w = Math.hypot(wx, wz), m = q.v0 * 1.35 + (d > 1.5 ? 1 : 0) + (q.fleeT > 0 ? 3 : 0); if (w > m) { wx *= m/w; wz *= m/w; } if (d < .22 && sp < .1) wx = wz = 0; steer(p, wx + p.avx*.5, wz + p.avz*.5, dt); keep(p, l, q.next && (!q.next.x || q.go) ? q.next : null, q.prev);
    if (d > 9) { p.lead = null; p.v0 = q.v0; rejoin(p); } if (q.state === 'idle') { p.face = q.face; if (p.base === POSE.stand || p.base === walkPose(p)) { p.base = R() < .5 ? POSE.hipL : POSE.hipR; p.gest = 4; } } else if (p.gest === 4) { p.gest = 0; p.base = walkPose(p); }
  }
  // Free movement, tested against walls every step. Only for the few people who are not on the network.
  const roamOut = [0, 0];
  function roam(p, dx, dz) { if (p.own?.room) { if (!p.own.room(p.x + dx, p.z + dz, p)) return 0; p.x += dx; p.z += dz; return Math.hypot(dx, dz); } const r = geo.move(p.x, p.z, dx, dz, .28, undefined, roamOut); const moved = Math.hypot(r[0] - p.x, r[1] - p.z); p.x = r[0]; p.z = r[1]; return moved; }
  function toward(p, x, z, v, dt) { const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, dt*6), s = Math.min(v, d * 2.5 + .15); p.vx += (dx/d*s + p.avx*.6 - p.vx) * k; p.vz += (dz/d*s + p.avz*.6 - p.vz) * k; const m = roam(p, p.vx*dt, p.vz*dt); if (m < Math.hypot(p.vx, p.vz) * dt * .3) p.t -= dt * 3; return d; }

  // ---- when something happens
  function solo(p) { if (p.lead) p.lead = null; for (const f of act) if (f.lead === p) { f.lead = null; if (f.state === 'follow') { f.v0 = p.v0; if (p.link) { f.link = p.link; f.next = f.prev = null; f.state = 'walk'; } else rejoin(f); } } if (p.group) { p.group.n--; if (p.group.talker === p) p.group.talker = null; p.group = null; } leaveSeat(p); flag(p, PART.phone, 0); p.phoneT = 0; p.face = null; }
  // Somebody with a part to play (p.script) remembers where they were and what they were doing, to go back to it.
  function disturb(p) {
    if (!p.script || p.home) return; const h = p.homeBuf || (p.homeBuf = {});
    h.x = p.x; h.z = p.z; h.y = p.y; h.yaw = p.yaw; h.wantYaw = p.wantYaw ?? p.yaw; h.base = p.base; h.gest = p.gest; h.blend = p.blend; h.lock = p.lockPose; h.flags = p.flags; h.go = false; p.home = h;
  }
  const lift = (p, speed) => { if (speed > 8) { p.fy = Math.max(p.fy || 0, Math.min(2.4, (speed - 7) * .22)); p.y = Math.max(p.y, .08); } };      // hit fast, people leave the ground
  // Children are never hurt: whatever would knock them down, they jump clear of it.
  // what they were wearing or holding comes off them
  const spill = ctx.dropped = new Dropped(ctx);
  // an umbrella is let go at the first blow, standing or not: it never just folds away
  function dropBrolly(p, vx, vz) {
    if (!p.brolly || p.own) return; const it = spill.drop('umbrella', p.x, 1.75 * p.scale, p.z, vx, vz, umbrellaColor(p.seed));
    if (it) { (p.lost ||= []).push({ it, part: 0, brolly: true }); p.brolly = false; p.noBrolly = true; }
  }
  function spillFrom(p, vx, vz) {
    if (p.held || p.own || p.script && !p.reactive) return;
    const out = (kind, part, high) => { const it = spill.drop(kind, p.x, high, p.z, vx, vz); if (!it) return; (p.lost ||= []).push({ it, part }); if (part) flag(p, part, 0); else p.prop = null; };
    for (const k of DROPPABLE) if (p.flags & (1 << (PART[k] - 1))) out(k, PART[k], k === 'cap' || k === 'sunhat' ? 1.65 * p.scale : 1);
    if (p.prop === 'trolley') { p.hadTrolley = true; out('trolley', 0, .5); }
    dropBrolly(p, vx, vz);
  }
  function giveBack(p, l) { spill.remove(l.it); if (l.part) flag(p, l.part, 1); else if (l.brolly) p.noBrolly = false; else p.prop = 'trolley'; p.lost.splice(p.lost.indexOf(l), 1); }
  // back for one's things: walk to each, bend down, take it up
  function fetch(p, dt) {
    const l = p.lost?.[0]; p.t += dt;
    if (!l) { p.bend = 0; return rejoin(p); }
    if (l.it.held) { p.lost.splice(0, 1); return; }      // the player has taken it: they let it be
    if (l.it.gone || p.t > 25 || Math.hypot(l.it.x - p.x, l.it.z - p.z) > 22) { giveBack(p, l); return; }
    const d = Math.hypot(l.it.x - p.x, l.it.z - p.z);
    if (d > .55) { p.bend = 0; p.base = walkPose(p); toward(p, l.it.x, l.it.z, p.v0, dt); }
    else if (l.it.rest) { p.vx = p.vz = 0; p.base = POSE.crouch; p.wantYaw = yawTo(l.it.x - p.x, l.it.z - p.z); if ((p.bend += dt) > .9) { giveBack(p, l); p.bend = 0; p.base = POSE.stand; } }
    else p.vx = p.vz = 0;
    shove(p, dt);
  }
  function knock(p, vx, vz, spin = 0, hit) { if (p.immortal) return; if (isChild(p)) { dodge(p, vx, vz, p.x - vx, p.z - vz); return; }
    if (p.state === 'fall' && !(p.up && p.pose[K.drop] < .5) && !(p.dead && !p.rag && !p.held)) return; p.alight = null; p.up = null; p.still = false; p.freeze = p.hideIn = 0; reactions.stop(p); disturb(p); solo(p); const s = Math.hypot(vx, vz), m = Math.min(1, (hit?.max || VMAX) / (s || 1)); p.vx = vx * m; p.vz = vz * m; p.state = 'fall'; p.t = 0; p.spin = spin; p.gest = 0; p.force = s; stats.knocked++; spillFrom(p, vx, vz); p.lie = .35 + R() * .6 + Math.min(.8, s * .05);
    // a ragdoll while there is room for one and near enough to tell; past that the plain posed fall
    if ((p.rag || Math.hypot(p.x - cam.x, p.z - cam.z) < 45) && dolls.start(p, p.vx, p.vz, hit || { h: 1.1, spread: .6, base: .45, up: .6 })) { p.thud = true; p.spin = 0; p.roll = 0; p.fy = undefined; p.walkA = 0; p.y = 0; }
    if (s > 3 && !p.dead) bus.emit('pedhit', { x: p.x, z: p.z, vx, vz, woman: p.woman, age: p.age });
    if (s > .5) { const y0 = p.yaw, c = (-Math.sin(y0) * vx - Math.cos(y0) * vz) / s; p.onBack = c < -.15 || c < .3 && R() < .5; p.fallYaw = yawTo(p.onBack ? -vx : vx, p.onBack ? -vz : vz); if (spin) p.fallYaw = yawTo(vx, vz) + (Math.cos(yawTo(vx, vz) + Math.PI / 2 - y0) > 0 ? 1 : -1) * Math.PI / 2; } else p.fallYaw = undefined; }      // the body turns as it goes down, it does not snap round
  function hitByVehicle(p, vx, vz) {
    if (!p.on || p.immortal || p.hidden || p.state === 'fall' && !(p.up && p.pose[K.drop] < .5) || p.y > .6) return;
    const speed = Math.hypot(vx, vz);
    if (speed < 2.2) return;
    const big = veh.some(m => (m.kind === 'bus' || m.kind === 'tram') && onBox(m, p.x, p.z, 1.2));
    // a bumper takes the legs from under them; the flat front of a bus takes all of them at once
    knock(p, vx * .42, vz * .42, speed > 11 ? 1 : 0, big ? { h: 1, spread: 1.2, base: .6, up: .6, max: 7 } : { h: .55, spread: .5, base: .2, up: Math.min(1.1, speed * .07), max: 7 }); if (!p.rag) lift(p, speed);
    health.hurt(p, (speed - 2) * (big ? 14 : 8.5), vx / speed, vz / speed, .7, veh.some(m => m.kind === 'tram' && onBox(m, p.x, p.z, 1.2)) ? 'tram' : speed > 25 ? 'fast' : undefined);
  }
  // A vehicle leaning slowly on somebody: they are pushed along, step aside, and go down if it keeps coming. (nx, nz) points
  // away from the vehicle, d = how far it is into them. False when they do not give way, and the vehicle has to stop.
  function nudge(p, nx, nz, d, v) {
    if (!p.on || p.immortal || p.hidden || p.held || p.alight || p.y > .6 || p.script && !p.reactive) return false;
    const now = performance.now() / 1000;
    if (!(now - p.nudgeAt < .4)) p.nudged = now; p.nudgeAt = now;
    const x = p.x, z = p.z; solids.move(p, nx * (d + .004), nz * (d + .004)); const gave = (p.x - x) * nx + (p.z - z) * nz;
    if (p.state === 'wall') { p.wallX += p.x - x; p.wallZ += p.z - z; p.tx += p.x - x; p.tz += p.z - z; }
    else if (p.state !== 'dodge' && now - p.nudged < .05) dodge(p, v.vx || nx, v.vz || nz, v.x, v.z, true);
    if (!isChild(p) && (now - p.nudged > .55 || gave < d * .4 && now - p.nudged > .2)) { knock(p, nx * 1.3, nz * 1.3, 0, { h: .9, spread: .7, base: .5, up: .05 }); return true; }
    return gave > d * .4;
  }
  // ---- the player's fists. Whoever is in front can be hit: on their feet, sitting, lying down or getting up again.
  const joints = new Float32Array(39), aimAt = { p: null, rider: null, x: 0, y: 0, z: 0, d: 0, down: false };
  // only facades stop a fist: counters, railings and kerbs are low enough to reach over
  function walled(x, z) {
    const ax = ctx.player.x, az = ctx.player.z, ex = x - ax, ez = z - az, m = geo.walls.m;
    for (let i = Math.floor(Math.min(ax, x) / 16); i <= Math.floor(Math.max(ax, x) / 16); i++) for (let j = Math.floor(Math.min(az, z) / 16); j <= Math.floor(Math.max(az, z) / 16); j++) for (const w of m.get(i*4096+j) || []) {
      if (w.off || w.meshed || !w.building) continue; const bx = w.b[0] - w.a[0], bz = w.b[1] - w.a[1], d = ex*bz - ez*bx; if (!d) continue;
      const t = ((w.a[0] - ax)*bz - (w.a[1] - az)*bx) / d, u = ((w.a[0] - ax)*ez - (w.a[1] - az)*ex) / d; if (t > 0 && t < 1 && u >= 0 && u <= 1) return true; }
    return false;
  }
  // What the fist would meet. Standing people are forgiving targets (in front, roughly at the height looked at); somebody on
  // the ground is picked by the joint nearest to the line of sight. Looking down prefers the one on the ground.
  function aimPunch(yaw, pitch) {
    const eye = ctx.camera.position, P = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw), cp = Math.cos(pitch), dx = fx * cp, dy = Math.sin(pitch), dz = fz * cp, tip = Math.tan(clamp(pitch, -1.45, 1.45));
    let up = null, upScore = 1e9, upY = 0, upD = 0, low = null, lowScore = 1e9, lx = 0, ly = 0, lz = 0, lm = 0;
    for (const p of act) {
      if (p.hidden || p.held || p.fade < .3 || isChild(p) || Math.abs(p.x - P.x) > 3 || Math.abs(p.z - P.z) > 3) continue;
      const floor = p.fl || 0;
      if (p.state !== 'fall') {
        const ax = p.x - P.x, az = p.z - P.z, d = Math.hypot(ax, az) || .01, dot = (ax * fx + az * fz) / d;
        if (d > 2.1 || dot < (d < .7 ? .25 : .62)) continue;
        const base = floor + p.y, top = base + (1.75 - p.pose[K.drop]) * p.scale, at = eye.y + tip * d;
        if (at < base - .25 || at > top + .6) continue;
        const score = d + (1 - dot) * 1.6; if (score < upScore && (p.own?.room || !walled(p.x, p.z))) { up = p; upScore = score; upD = d; upY = clamp(at - base, .35, top - base - .05) / p.scale; }
      } else {
        const J = p.rag ? p.rag.x : joints; if (!p.rag) dolls.place(p, joints);
        for (let i = 0; i < 39; i += 3) {
          if (p.cut & SEVERED[i / 3]) continue;
          const x = J[i], y = J[i+1] + floor, z = J[i+2], ax = x - P.x, az = z - P.z, d = Math.hypot(ax, az);
          if (d > 1.75 || d > .45 && (ax * fx + az * fz) / d < .35) continue;
          const rx = x - eye.x, ry = y - eye.y, rz = z - eye.z, t = Math.max(0, rx * dx + ry * dy + rz * dz), miss = Math.hypot(rx - dx * t, ry - dy * t, rz - dz * t);
          if (miss > .55) continue; const score = miss + d * .25;
          if (score < lowScore && (p.own?.room || !walled(x, z))) { low = p; lowScore = score; lm = miss; lx = x; ly = y; lz = z; }
        }
      }
    }
    const rider = aimRider(ctx, yaw, pitch, up ? Math.min(upD, 1.75) : 1.75);
    if (low && (!up && !rider || pitch < -.5 && lm < .4)) return Object.assign(aimAt, { p: low, rider: null, x: lx, y: ly, z: lz, d: Math.hypot(lx - P.x, lz - P.z), down: true });
    if (rider) return Object.assign(aimAt, { p: null, rider, down: false });
    return up ? Object.assign(aimAt, { p: up, rider: null, x: up.x, z: up.z, y: upY, d: upD, down: false }) : null;
  }
  // which part of somebody the aiming dot is on, for the choice of the kick (layers/controls.js)
  function aimZone(yaw, pitch) {
    const a = aimPunch(yaw, pitch); if (!a) return null;
    return a.down ? 'down' : a.rider ? 'body' : a.y > 1.45 ? 'head' : a.y < .95 ? 'legs' : 'body';
  }
  function punch(yaw, pitch, move = 'jab') {
    if (ctx.mode !== 'walk' || ctx.driver && (ctx.driver.kind !== 'walk' || ctx.driver.seated)) return false;
    wake(ctx.player.x, ctx.player.z, 2.6, ctx.camera.position.y - .8);
    wakeLight(ctx.player.x,ctx.player.z,2.6,ctx.camera.position.y-.8);
    const mv = MOVES[move] || MOVES.jab, a = aimPunch(yaw, !mv.leg || move === 'highkick' ? pitch : Math.min(pitch, move === 'lowkick' ? -.65 : -.32));
    // nobody there: a dog is low, so a fist has to be aimed down at it
    if (!a) return (mv.leg ? move !== 'highkick' : pitch < -.3) && props.strikeAhead(ctx.player.x, ctx.player.z, yaw, mv.leg ? 1.9 : 1.6, (2.6 + mv.push) * (ctx.blowPower || 1), 2 * (ctx.blowPower || 1));
    const player = ctx.player, fx = -Math.sin(yaw), fz = -Math.cos(yaw), damage = mv.dmg * (.85 + R() * .3) * (ctx.blowBonus || 1), target = a.p || a.rider;
    // where the fist or the foot comes from: which side of the player, so of the one who takes it
    const hand = move === 'cross' || move === 'uppercut' || mv.leg ? 1 : -1;
    if (a.rider) { unhorse(ctx, a.rider); ctx.audio?.play?.('hitHeavy', 1, a.rider); }
    else if (a.down) { strikeDown(target, a, fx, fz, damage, mv.leg ? 1.45 : 1); ctx.audio?.play?.(mv.leg ? mv.sound : 'hitBody', 1, target); }
    else {
      let dx = a.d > .05 ? (target.x - player.x) / a.d : fx, dz = a.d > .05 ? (target.z - player.z) / a.d : fz;
      const rx = -fz, rz = fx, ox = rx * hand * .09 - dx * .12, oz = rz * hand * .09 - dz * .12;       // where on them it lands
      if (move === 'hook' || mv.arc) { dx -= rx * hand * .9; dz -= rz * hand * .9; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }      // it comes round from the side
      const y = move === 'uppercut' && a.y > 1.1 ? 1.55 : move === 'highkick' ? 1.6 : move === 'lowkick' ? Math.min(a.y, .7) : move === 'round' ? 1.1 : move === 'teep' ? clamp(a.y, .9, 1.15) : move === 'kick' ? Math.min(a.y, 1.15) : a.y, zone = y > 1.38 ? 'head' : y > .82 ? 'body' : 'legs';
      blow(target, y, dx, dz, damage, { move, mv, zone, ox, oz });
      ctx.audio?.play?.(mv.leg ? mv.sound : zone === 'head' ? (mv.daze > .8 ? 'hitHeavy' : 'punch') : 'hitBody', 1, target);
    }
    stats.punched++;
    // only those right there react: the closest step away, the others turn to look
    for (const p of act) {
      if (p === target || p.react || p.state === 'fall') continue; const d = Math.hypot(p.x - target.x, p.z - target.z); if (d > 8) continue;
      watch(p, player.x, player.z, 1.5 + R() * 2);
      if (d < 2.4 && R() < .45) flee(p, player.x, player.z, 1.2 + R() * 1.6, 1.9);
    }
    return true;
  }
  // Both feet in the chest at the end of a flight (lib/dropkick.js), going (ux, uz): whoever stands just ahead is thrown down.
  // Returns how many were hit.
  function dropkick(ux, uz) {
    if (ctx.mode !== 'walk' || ctx.driver && (ctx.driver.kind !== 'walk' || ctx.driver.seated)) return 0;
    const P = ctx.player, power = ctx.blowPower || 1, k = 1 + (power - 1) * .5; let hit = 0;      // a wound-up one throws them farther
    const feet = ctx.deep || ctx.driver?.deck ? ctx.camera.position.y - 1.7 : (P.floor || 0) + (P.lift || 0); wake(P.x, P.z, 2.6, feet + 1);
    for (const p of act) {
      if (hit >= (power > 1.8 ? 4 : 2) || spared(p) || p.hidden || p.held || p.fade < .3 || p.state === 'fall' || Math.abs(p.x - P.x) > 2 || Math.abs(p.z - P.z) > 2) continue;
      const ax = p.x - P.x, az = p.z - P.z, d = Math.hypot(ax, az) || .01, high = (p.fl || 0) + p.y - feet;
      if (d > 2 || (ax * ux + az * uz) / d < (d < .7 ? .15 : .6) || high > .9 || high < -2.2 || !p.own?.room && walled(p.x, p.z)) continue;
      hit++; stats.punched++; const damage = 34 * (.85 + R() * .3) * k;
      dropBrolly(p, ux * 3, uz * 3); p.struck = true; p.daze = 0;
      knock(p, ux * 6 * k, uz * 6 * k, 0, { h: 1.15, spread: .4, base: .4, up: 1.2 + (power - 1) * 1.9, max: 7 * k });
      health.hurt(p, damage, ux, uz, 1.25, 'fist'); p.lie = 35 + R() * 25;      // one is enough: out cold
      ctx.audio?.play?.('highKick', 1, p); ctx.audio?.play?.('hitKick', 1, p);
      bus.emit('pedhit', { x: p.x, z: p.z, vx: ux, vz: uz, woman: p.woman, age: p.age, fist: true });
      for (const q of act) { if (q === p || q.react || q.state === 'fall' || Math.hypot(q.x - p.x, q.z - p.z) > 8) continue; watch(q, P.x, P.z, 2 + R() * 2); if (R() < .5) flee(q, P.x, P.z, 2 + R() * 2, 2.6); }
    }
    if (!hit && props.strikeAhead(P.x, P.z, Math.atan2(-ux, -uz), 2, 7 * k, 3 * k)) hit = 1;
    if (!hit) { const v = aimRider(ctx, Math.atan2(-ux, -uz), -.2, 1.7); if (v) { unhorse(ctx, v); ctx.audio?.play?.('hitHeavy', 1, v); hit = 1; } }
    return hit;
  }
  // A blow on somebody standing: head and body are thrown by it, they stagger and cover up; enough blows in a row (or no
  // life left) and they go down, get up again after a while, and so on until there is nothing left of them.
  function blow(p, y, dx, dz, damage, how = { move: 'jab', mv: MOVES.jab, zone: 'head', ox: -dx * .12, oz: -dz * .12 }) {
    if (p.immortal) return;
    const { move, mv, zone, ox, oz } = how, now = health.clock;
    // a low kick on somebody running, or caught clean in a combination, takes the legs from under them
    const bonus = ctx.blowBonus || 1, trip = move === 'lowkick' && (p.fleeT > 0 && p.fv > 2 || p.sp > 2.4 || R() < (bonus > 1 ? .3 : .1));
    dropBrolly(p, dx * 2, dz * 2); p.struck = true; p.daze = Math.max(0, (p.daze || 0) - (now - (p.blowAt ?? -99)) * .55); if (now - (p.blowAt ?? -99) > 6) p.need = p.age === 2 || p.hp < 35 ? 2.2 : 3.6 + R() * 1.2; p.blowAt = now;
    p.daze += mv.daze * bonus * (zone === 'head' ? 1.1 : zone === 'legs' ? .8 : 1);
    // wound up all the way: they leave the ground, fly and come down flat
    if ((ctx.blowPower || 1) >= 2.55 && !isChild(p)) {
      p.daze = 0; knock(p, dx * 8.5, dz * 8.5, 0, { h: 1.15, spread: .8, base: .75, up: 4.2, max: 9.5 });
      health.hurt(p, damage, dx, dz, y, 'fist'); p.lie = 3 + R() * 2 + (100 - p.hp) / 35; return; }
    if (p.daze >= p.need || p.hp <= damage * 1.3 || trip) {
      p.daze = 0; const v = (1.3 + mv.push * .9) * (ctx.blowPower || 1);
      knock(p, dx * v, dz * v, 0, { h: y, spread: move === 'lowkick' ? .6 : zone === 'legs' ? .45 : .3, base: move === 'kick' || move === 'teep' ? .3 : move === 'lowkick' ? .35 : .08, up: move === 'uppercut' ? 1.3 : move === 'highkick' ? .55 : .3 });
      health.hurt(p, damage, dx, dz, y, 'fist'); p.lie = .6 + R() * .8 + (100 - p.hp) / 35; return; }
    health.hurt(p, damage, dx, dz, y, 'fist'); if (isChild(p) || p.state === 'fall') return;
    if (p.daze < mv.daze * 1.5 || R() < .5) bus.emit('pedhit', { x: p.x, z: p.z, vx: dx, vz: dz, woman: p.woman, age: p.age, fist: true });
    if (!p.react) {
      if (p.state === 'sit') { p.off = !!p.seat; leaveSeat(p); p.group = null; }
      disturb(p); solo(p);
      p.hipX = (OUTFITS[p.outfit].J || JOINTS[OUTFITS[p.outfit].sex]).hip * p.row[ROW.build];
    }
    p.fleeT = 0; p.path = null; p.angry = [ctx.player.x, ctx.player.z]; p.state = 'fist'; p.gest = 0; p.look = null; p.lookT = 0; p.jolt = 0; flag(p, PART.phone, 0); flag(p, PART.drink, 0);
    reactions.hit(p, { zone, dx, dz, ox, oz, move, push: mv.push * (ctx.blowPower || 1) });
    p.walkA = 0; p.sp = 0;
  }
  // somebody covering up after a blow (or back on their feet after one)
  const reactFace = [0, 0], reactThreat = [0, 0];
  function reacting(p, dt) {
    const P = ctx.player, close = Math.hypot(P.x - p.x, P.z - p.z) < 6;
    let face = p.angry;
    if (close) { reactFace[0] = P.x; reactFace[1] = P.z; face = reactFace; }
    let threat = null;
    if (ctx.mode === 'walk' && !ctx.driver) { reactThreat[0] = P.x; reactThreat[1] = P.z; threat = reactThreat; }
    const t = reactions.step(p, dt, face, threat);
    p.vx = p.vz = 0;
    if (t < 2.7) return;
    reactions.stop(p); p.angry = null; p.blend = 7;
    if (p.home) goHome(p); else { p.state = 'x'; p.base = walkPose(p); if (close) flee(p, P.x, P.z, 3 + R() * 3, p.hp < 50 ? 1.2 : 2.6); if (p.state === 'x') rejoin(p); }
  }
  // A blow from above: the body goes limp where it was (getting up is over), the part that is hit is driven down and away,
  // the rest jumps with it.
  function strikeDown(p, a, fx, fz, damage, power = 1) {
    health.hurt(p, damage, fx, fz, .25, 'fist');
    if (performance.now() - (p.bootAt || -1e9) < 150) return;      // already sent flying by this very kick
    p.up = null; p.still = false; p.roll = 0; p.fy = undefined; p.t = 0;
    if (!p.rag && !dolls.start(p, 0, 0, { h: .5, spread: .5, base: 0 })) { p.t = .3; return; }      // no ragdoll to spare
    p.rag.lying = true; dolls.jab(p, a.x, a.y - (p.fl || 0), a.z, fx * 2.6 * power, -3.5 * power, fz * 2.6 * power, 1.3 * power);
    if (!p.dead) { p.lie = 1 + R() * .8 + (100 - p.hp) / 45; if (R() < .5) bus.emit('pedhit', { x: p.x, z: p.z, vx: fx, vz: fz, woman: p.woman, age: p.age }); }
  }
  // A kick at whoever is already on the ground, dead or alive: they leave it, going (ux, uz) at v m/s and up m/s
  function boot(x, z, ux, uz, v, up, reach) {
    let n = 0;
    wake(x, z, reach + .5, ctx.camera.position.y - .8);
    for (const p of act) {
      if (p.state !== 'fall' && !p.dead || !p.on || p.held || p.hidden || isChild(p) || Math.abs(p.x - x) > reach + 1 || Math.abs(p.z - z) > reach + 1) continue;
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d > reach + .5 || d > .6 && (dx * ux + dz * uz) / d < .4) continue;
      if (!p.rag && !dolls.start(p, 0, 0, { h: .2, spread: .6, base: 0 })) continue;
      dolls.fling(p, ux * v, up, uz * v); p.state = 'fall'; p.up = null; p.still = false; p.t = 0; p.vx = ux * v; p.vz = uz * v; p.force = v; p.lie = Math.max(p.lie || 0, 1 + R()); p.bootAt = performance.now(); n++;
      health.hurt(p, v * 2, ux, uz, .25, 'fist');
    }
    return n;
  }
  // Running from (x, z), each in their own way: a start of a different length, a direction well to one side or the other,
  // their own speed; some duck where they are, some run a little and then crouch. Companions mostly lose each other.
  function flee(p, x, z, t, v) {
    if (p.state === 'fall' || p.state === 'dodge' || p.state === 'wall' || p.alight || (p.script && !p.reactive) || p.dead) return;
    const fresh_ = !(p.fleeT > 0);
    if (p.script) disturb(p);
    let dx = p.x - x, dz = p.z - z; const d = Math.hypot(dx, dz) || 1, a = (R() + R() - 1) * 1.5, c = Math.cos(a), si = Math.sin(a); dx /= d; dz /= d;
    if (p.lead && p.age && p.lead.age && R() < .65) { const q = p.lead; p.lead = null; if (p.state === 'follow' && q.link) { p.link = q.link; p.next = p.prev = null; p.v0 = q.v0; p.go = q.go; p.state = 'walk'; } }
    if (p.state !== 'walk' && p.state !== 'follow') { const own = p.group; solo(p); rejoin(p); if (own && p.state === 'rejoin') p.node = awayNode(p, dx * c - dz * si, dx * si + dz * c) || p.node; }
    p.fx = dx * c - dz * si; p.fz = dx * si + dz * c; p.fleeT = t * (.8 + R() * .5);
    p.fv = p.age === 2 ? Math.min(v, 1.1 + R() * .9) : v * (.6 + R() * .65);
    p.goalX = p.fx; p.goalZ = p.fz; p.lat = R() * 1.7 - .85; p.paceT = 0; if (!p.prop) p.base = POSE.stand; p.phoneT = 0; p.next = p.link?.x ? p.next : null;
    if (fresh_) {
      const r = R(), near = d < 3; p.cower = r < .1 ? POSE.crouch : r < .17 ? POSE.guard : POSE.startle;
      p.freeze = !near && r < .1 ? 2 + R() * 3 : !near && r < .17 ? 1.2 + R() * 2.5 : R() * (near ? .2 : .7);
      p.hideIn = r > .9 ? 1.5 + R() * 2.5 : 0;
    }
    if (p.link && !p.link.x && p.link.dx * p.fx + p.link.dz * p.fz < -.2) for (const q of p.link.b.L) if (q.b === p.link.a) { p.prev = p.link; p.link = q; p.next = null; break; }
    bus.emit('fear', p);
  }
  // a point of the network out in one's own direction, so that a circle of friends does not all make for the same one
  function awayNode(p, fx, fz) { let best = null, bs = .3; nav.at(p.x, p.z, 9, n => { if (!n.L.length) return; const dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz) || 1, s = (dx * fx + dz * fz) / d - Math.abs(d - 5) * .06 + R() * .25; if (s > bs && !nav.blocked(p.x, p.z, n.x, n.z)) { bs = s; best = n; } }); return best; }
  // How far one can get to that side before a wall. Stay on the same storey.
  function room(p, ux, uz) {
    let d = 0;
    while (d < 1.3) {
      const x=p.x+ux*(d+.1), z=p.z+uz*(d+.1);
      if (!(p.own?.room ? p.own.room(x,z,p) : geo.free(x,z,.26,false,(p.fl||0)+.5))) break;
      d+=.1;
    }
    return d;
  }
  // Take a real backward step to the side, facing the street, then brace if there is a wall.
  function flatten(p, x, z, ux, uz, r) {
    p.state = 'wall'; p.t = 0;
    p.wallX = p.x; p.wallZ = p.z;
    p.tx = p.x + ux*r; p.tz = p.z + uz*r;
    p.wallDistance = r; p.wallDuration = .18 + .55*r;
    p.wallYaw = Math.atan2(ux, uz); p.wantYaw = p.wallYaw;
    p.vx = p.vz = p.avx = p.avz = 0;
    p.walkA = p.sp = p.run = 0; p.turning = false;
    p.bx = x; p.bz = z; p.base = r < .8 ? POSE.wall : POSE.stand; p.gest = 0;
    watch(p, x, z, 1.5); stats.dodged++; bus.emit('fear', p);
  }
  // Keep the pose while a vehicle is passing this person's side of the street.
  function passing(p) {
    for (let i = 0; i < veh.length; i++) {
      const v = veh[i];
      const speed = Math.hypot(v.vx, v.vz);
      if (speed < .4) continue;
      const dx = p.x - v.x, dz = p.z - v.z;
      const along = (dx*v.vx + dz*v.vz)/speed, across = Math.abs(dx*v.vz - dz*v.vx)/speed;
      if (across < v.hw + 2 && along > -v.hl - 1 && along < v.hl + Math.max(2, speed*1.2) && !geo.apart?.(p, v)) return true;
    }
    return false;
  }
  // Always move to one's own side: crossing in front of the vehicle is only
  // considered if the person stands on its centreline.
  function dodge(p, vx, vz, x, z, slow) {
    if (p.immortal || p.state === 'fall' || p.state === 'dodge' || p.state === 'wall' || p.alight) return;
    if (p.script && !p.reactive) return;
    const s = Math.hypot(vx, vz) || 1, hx = vx/s, hz = vz/s, c = hx*(p.z - z) - hz*(p.x - x);
    let sg = c > 0 ? 1 : -1, r = room(p, -hz*sg, hx*sg);
    if (Math.abs(c) < .05) {
      const o = room(p, hz*sg, -hx*sg);
      if (o > r) { sg = -sg; r = o; }
    }
    disturb(p); solo(p);
    if (r < .8 || slow) return flatten(p, x, z, -hz*sg, hx*sg, r);
    const v = 4.4 * r / 1.3;
    p.state = 'dodge'; p.t = 0; p.vx = -hz*sg*v + hx*.6; p.vz = hx*sg*v + hz*.6;
    p.bx = x; p.bz = z; p.base = POSE.leap; stats.dodged++; bus.emit('fear', p);
  }
  // something frightening at (x, z): everybody around runs from it (layers/fire.js)
  function panic(x, z, r, t = 4) { for (const p of act) { if (p.fleeT > 1 || p.state === 'fall' || p.state === 'dodge' || p.state === 'wall' || (p.script && !p.reactive) || p.y > .6 || Math.abs(p.x - x) > r || Math.abs(p.z - z) > r || Math.hypot(p.x - x, p.z - z) > r) continue; flee(p, x, z, t + R() * 3, 3.6); } }
  const watch = (p, x, z, t) => { p.look = p.lookBuf || (p.lookBuf = [0, 0]); p.look[0] = x; p.look[1] = z; p.lookT = t; };
  bus.on('impact', e => {
      const r = e.r || 1.5, s = Math.hypot(e.vx || 0, e.vz || 0), mine = e.by === 'player', train = e.by === 'train'; if (s < 1.5) return;
      wake(e.x, e.z, r + (train ? .6 : 2.5), e.y === undefined ? undefined : e.y + 1, train);
      if (!e.deep) wakeLight(e.x,e.z,r+1.1,e.y === undefined ? undefined : e.y+1);      // (a train does not run over its own passengers)
    for (let i = act.length - 1; i >= 0; i--) { const p = act[i], d = Math.hypot(p.x - e.x, p.z - e.z); if (d > r + 2.5 || p === e.by || p.y > .5 || !!p.deep !== !!e.deep || train && p.own?.frame || e.y !== undefined && p.own && Math.abs((p.fl || 0) + 1 - e.y) > 3) continue;
      if (d < r * .6 + .35 && s > 2.2) { knock(p, e.vx * .6, e.vz * .6, 0, { h: .7, spread: .55, base: .25, up: Math.min(1.5, s * .1) }); if (!p.rag) lift(p, s); if (mine) scare(9); if (e.by !== 'explosion') health.hurt(p, (s - 3) * 7, e.vx / s, e.vz / s, .7, train ? 'train' : s > 25 ? 'fast' : undefined); continue; }
      if (d < r + 1.1 && R() < .75) dodge(p, e.vx || 0, e.vz || 0, e.x, e.z); } });
  bus.on('horn', e => { for (const p of act) { const d = Math.hypot(p.x - e.x, p.z - e.z); if (d > 26 || (p.script && !p.reactive)) continue; watch(p, e.x, e.z, 1.2 + R() * 1.6); if (d < 14 && (p.link?.x || p.link?.a.t === 3)) p.hurry = 2.5; } });
  bus.on('eject', e => { let p = take(6, { plain: 1, age: 1 }); if (!p) { const q = act.find(a => removable(a) && hiddenAt(a.x, a.z)); if (!q) return; drop(q); p = take(6, { plain: 1, age: 1 }); } p.fromVehicle = true; const f = geo.keepFree(e.x, e.z, .3); place(p, f[0], f[1], e.yaw || 0); p.fade = 1; p.ejected = true;
    if (e.v?.t && !e.look && Math.hypot(e.v.vx || 0, e.v.vz || 0) < 3) { p.ejected = false; e.person = p; climbOut(p, e); return; }      // out of a vehicle that stands or crawls: seen getting out
    if (e.step) { p.ejected = false; e.person = p; if (e.look) dressAs(p, e.look); place(p, p.x, p.z, p.yaw); p.alight = alight.stepDown(p, e.step[0], e.step[1], e.step[2]); p.angry = [e.from[0], e.from[1]]; p.state = 'fist'; p.t = 5; return; }
    if (e.flee) { p.ejected = false; p.state = 'x'; flee(p, e.flee[0], e.flee[1], 7 + R() * 5, e.pace || 3.6); e.person = p; return; }      // a driver leaving the car on their own feet (lib/traffic-react.js)
    // out of a vehicle below the street: they are down there too
    for (const m of movers.near(e.x, e.z, 4, near)) if (isVehicle(m) && (m.ref === 'player' ? ctx.traffic?.driving?.v?.deep : m.ref?.deep) && ctx.deepAt) { const v = m.ref === 'player' ? ctx.traffic.driving.v : m.ref; p.own = ctx.deepAt; p.deep = true; p.crowd && (p.crowd = false, crowd--); p.fl = geo.vfloor(v, m.x, m.z) || 0; ground(p); break; }
    const inside_ = () => { for (const m of movers.near(p.x, p.z, 12, near)) if (isVehicle(m) && onBox(m, p.x, p.z, .28)) return m; return null; }; p.ghost = inside_(); const s = Math.hypot(e.vx || 0, e.vz || 0); p.y = .5; const k = s > .5 ? Math.min(6.5, 2 + s * .5) / s : 0, a = R() * 6.28; knock(p, k ? e.vx * k : Math.cos(a) * 2.5, k ? e.vz * k : Math.sin(a) * 2.5, 1, { h: 1.35, spread: .7, base: .5, up: s > 4 ? 1.2 : .1 }); if (!e.look) headOn(p, e);
    if (!e.look || e.angry) p.angry = e.from ? [e.from[0], e.from[1]] : [e.x, e.z]; p.struck = !!e.struck;
    if (e.look) {                                     // somebody who was visible in the vehicle: the same person, in the same pose
      const q = e.look, r = p.row, a = q.row; for (const i of [ROW.scale, ROW.build, ROW.head, ROW.skin, ROW.hair, ROW.top, ROW.bottom, ROW.shoe, ROW.accent, ROW.bag, ROW.flags, ROW.belly, ROW.style]) r[i] = a[i]; p.outfit = q.outfit; p.scale = q.scale; p.flags = q.flags; p.age = q.age; p.woman = q.woman; p.oname = q.oname;
      for (let i = 0; i < 30; i++) p.pose[i] = a[P0 + i]; p.yaw = e.yaw; p.x = e.x; p.z = e.z; [p.x, p.z] = geo.keepFree(p.x, p.z, .15); p.ghost = inside_(); p.y = Math.max(0, e.y); p.pose[K.drop] = Math.max(0, -e.y) / p.scale; p.fy = e.up || 0; if (e.up) p.y = Math.max(p.y, .02); const w = Math.hypot(e.vx, e.vz); p.state = 'x'; knock(p, e.vx, e.vz, w > 3.2 ? 1 : 0, { h: 1.1, spread: 1.4, base: .85, up: 1 + (e.up || 0) * .5, max: 16, grip: w > 3 ? .22 : 1 }); if (!p.rag && w > 6) { p.vx = e.vx * Math.min(1, 11 / w); p.vz = e.vz * Math.min(1, 11 / w); } movers.update(p);
      if (e.mine) { p.double = true; p.quick = true; p.lie = .15; p.angry = null; }
    } e.person = p;
    // thrown out of a vehicle (or punched off a two-wheeler): it hurts as much as it was fast
    if (!e.mine) health.hurt(p, e.angry ? 24 : (Math.hypot(e.vx || 0, e.vz || 0) - 4) * 6, 0, 0, 1.2); });

  bus.on('runover', e => { const p = e.person; if (p?.on && !p.held) { const s = Math.hypot(e.vx, e.vz); health.hurt(p, 14 + s * 7, e.vx / (s || 1), e.vz / (s || 1), .3, s > 25 ? 'fast' : undefined); } });
  // A rider struck head on by something bigger goes over the top of it and comes down behind.
  function headOn(p, e) {
    let car = null, top = 4; for (const m of movers.near(e.x, e.z, 7, near)) { const s = Math.hypot(m.vx || 0, m.vz || 0); if (isVehicle(m) && m.hw > .6 && s > top && onBox(m, e.x, e.z, 1.6) && (e.x - m.x) * m.vx + (e.z - m.z) * m.vz > 0) { car = m; top = s; } }
    if (!car) return; const ux = e.ux || 0, uz = e.uz || 0, own = -(ux * car.vx + uz * car.vz) / top;     // the rider's speed towards the car
    if (own < 2.5) {                                   // standing still or going the same way: shoved ahead, at less than the car's speed
      const s = Math.hypot(p.vx, p.vz), max = Math.min(4.5, top * .4); if (s > max && p.rag) dolls.start(p, p.vx * max / s, p.vz * max / s, { h: .7, spread: .8, base: .4, up: .6 }); return; }
    const k = clamp(own * .9 + 2, 4.5, 8.5) / top;
    if (dolls.start(p, -car.vx * k, -car.vz * k, { h: 1.1, spread: 2, base: .9, up: clamp(2.6 + (own + top) * .08, 3, 4.8), grip: .4 })) { p.ghost = car; p.vx = -car.vx * k; p.vz = -car.vz * k; }
  }
  // ---- one person, one frame
  let pvx = 0, pvz = 0; const cam = ctx.camera.position, dist2 = p => (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2;
  const inView = (x, z) => { const dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz) || 1; return (dx * fwdX + dz * fwdZ) / d > cosFov || d < 4; };
  const hiddenAt = (x, z) => { const d = Math.hypot(x - cam.x, z - cam.z); if (d > FAR - 14) return true; if (high) return false; return !inView(x, z) && d > 9 || d > 6 && nav.blocked(cam.x, cam.z, x, z); };
  function step(p, dt) {
    const px = p.x, pz = p.z; p.tick++; const sp0 = Math.hypot(p.vx, p.vz);
    if (p.alight) { if (p.rag || p.dead || p.state === 'fall') p.alight = null; else return getOut(p, dt); }      // still getting out of a vehicle
    if ((p.state === 'idle' || p.state === 'chat' || p.state === 'sit') && tracks.blocked(p.x, p.z, .2)) { if (p.state === 'sit') { leaveSeat(p); p.group = null; p.state = 'rise'; p.t = .4; } else { solo(p); rejoin(p); } }
    if ((p.tick & 1) === 0 && p.state !== 'fall' && p.state !== 'dodge' && p.state !== 'wall' && p.state !== 'sit') avoid(p, sp0); let wantYaw = null;
    switch (p.state) {
      case 'walk': walk(p, dt); if (!p.on) return; if (p.next?.x && !p.go && p.sp < .2 && p.link) wantYaw = yawTo(p.next.dx, p.next.dz); break;
      case 'follow': follow(p, dt); break;
      case 'fetch': fetch(p, dt); break;
      case 'idle': {
        if (p.freeze > 0) { frightened(p, dt); break; }
        if (p.fleeT > 0) {                            // off the walking network (indoors, courtyards): run clear of the danger and then go back
          p.fleeT -= dt; const tx = p.fx * p.fv, tz = p.fz * p.fv; p.vx += (tx - p.vx) * Math.min(1, dt * 8); p.vz += (tz - p.vz) * Math.min(1, dt * 8);
          const moved = roam(p, p.vx * dt, p.vz * dt);
          if (moved < Math.hypot(p.vx, p.vz) * dt * .3) { const sg = (p.id & 1) ? 1 : -1, sx = -p.fz * sg, sz = p.fx * sg; p.vx = p.vx * .4 + sx * p.fv * .7; p.vz = p.vz * .4 + sz * p.fv * .7; roam(p, p.vx * dt, p.vz * dt); }
          p.avx = p.avz = 0; p.gest = 0;
          if (p.fleeT <= 0) { p.vx = p.vz = 0; p.t = 0; if (p.home) { goHome(p); break; } }
          break;
        }
        steer(p, p.avx * .25, p.avz * .25, dt, 4); if ((p.lead || p).link && !p.script) hold(p); else { p.x = px; p.z = pz; p.vx = p.vz = 0; } if (p.face) wantYaw = yawTo(p.face[0] - p.x, p.face[1] - p.z); if ((p.t -= dt) <= 0) { flag(p, PART.phone, 0); p.face = null; p.mode = null; if (p.lead) { p.state = 'follow'; p.base = walkPose(p); p.gest = 0; } else if (p.link && !p.link.b.dead) { p.state = 'walk'; p.base = walkPose(p); p.gest = 0; } else rejoin(p); } break; }
      case 'chat': { const g = p.group; p.vx = p.vz = 0; if (!g) { rejoin(p); break; } wantYaw = yawTo(g.x - p.x, g.z - p.z); p.gest = g.talker === p ? 1 : 2; p.sipT = (p.sipT ?? R() * 9) - dt; if (p.base === POSE.drink && p.sipT < 0) { p.base = POSE.sip; p.sipT = 1.6; } else if (p.base === POSE.sip && p.sipT < 0) { p.base = POSE.drink; p.sipT = 5 + R() * 12; } break; }
      case 'sit': p.vx = p.vz = 0; if (p.seat && p.seat.state) { p.t = 0; flee(p, p.x - Math.sin(p.yaw), p.z - Math.cos(p.yaw), 3, 3); } if (p.state === 'sit' && (p.t -= dt) <= 0) { p.off = !!p.seat; leaveSeat(p); p.group = null; p.base = POSE.stand; p.state = 'rise'; p.t = 1.3; } break;
      case 'rise': p.vx = p.vz = 0; if (p.off && p.t < .8) { p.x -= Math.sin(p.yaw) * dt * .75; p.z -= Math.cos(p.yaw) * dt * .75; } if ((p.t -= dt) <= 0) rejoin(p); break;
      case 'rejoin': { const n = p.node, d = toward(p, n.x, n.z, p.fleeT > 0 ? p.fv : p.v0, dt); p.t -= dt; if (n.dead || p.t < 0) { p.t = 0; if (n.dead || hiddenAt(p.x, p.z)) return drop(p); p.x += (n.x - p.x) * Math.min(1, dt * 1.5) * (nav.blocked(p.x, p.z, n.x, n.z) ? 0 : 1); } if (d < Math.max(.12, Math.min(n.c, .5) * .9)) start(p, n, null); break; }
      case 'return': back(p, dt); if (!p.on) return; break;
      case 'dodge': { p.t += dt; const k = Math.min(1, p.t / .42); p.y = Math.sin(Math.min(1, k) * Math.PI) * .22; if (k >= 1) { p.y = 0; p.vx *= Math.max(0, 1 - dt*9); p.vz *= Math.max(0, 1 - dt*9); p.base = POSE.startle; } shove(p, dt); if (p.t > .42 && p.seed < .18 && !p.ejected && p.age !== 0) { knock(p, p.vx, p.vz); break; } if (p.t > .85) { p.state = 'x'; if (p.home) goHome(p); else if (dangerT > 0) flee(p, p.bx, p.bz, 2.5 + R()*3, 3.4); else { p.base = walkPose(p); rejoin(p); } } break; }
      case 'wall': {
        p.t += dt;
        const progress = wallStep(Math.min(1, p.t / p.wallDuration));
        const x = p.wallX + (p.tx - p.wallX)*progress;
        const z = p.wallZ + (p.tz - p.wallZ)*progress;
        if (p.own?.room ? p.own.room(x,z,p) : geo.free(x, z, .26, false, (p.fl || 0) + .5)) { p.x = x; p.z = z; }
        p.y = 0; p.vx = p.vz = 0;
        p.yaw = wrap(p.yaw + wrap(p.wallYaw - p.yaw)*Math.min(1, dt*12));
        if (p.t > p.wallDuration + .3 && !passing(p)) {
          p.state = 'x'; p.wantYaw = null;
          if (p.home) goHome(p); else { p.base = walkPose(p); rejoin(p); }
        }
        break;
      }
      case 'fall': fall(p, dt); break;
      case 'fist': if (p.react) { reacting(p, dt); break; } p.vx = p.vz = 0; wantYaw = yawTo(p.angry[0] - p.x, p.angry[1] - p.z); if ((p.t -= dt) <= 0) { p.gest = 0; p.angry = null; p.ejected = false; rejoin(p); } break;
      case 'script': { const w = p.path; if (w && p.pi < w.length) { const last = p.pi === w.length - 2, d = toward(p, w[p.pi], w[p.pi+1], p.v0 * 1.1, dt); p.t -= dt; p.base = p.prop === 'trolley' ? POSE.pull : POSE.stand; if (d < (last ? .12 : .5) || p.t < 0) { if (p.t < 0 && last) p.t = 8; p.pi += 2; if (p.pi >= w.length) { p.path = null; p.vx = p.vz = 0; const f = p.resolve; p.resolve = null; f?.(); } else p.t = 10; } } else { p.vx *= Math.max(0, 1 - dt*8); p.vz *= Math.max(0, 1 - dt*8); if (p.idle && !p.lockPose) { p.base = p.idle; p.gest = p.idle === POSE.carry ? 0 : 4; } } break; }
    }
    if (!p.on) return;
    // the city's walking network knows nothing of the stairwells cut in the station's paving: nobody crosses one in mid-air
    if (geo.pits && p.y < 1 && (p.state === 'walk' || p.state === 'script' || p.state === 'follow' || p.state === 'return' || p.state === 'rejoin')) offPits(geo, p);
    // nobody overlaps: gentle push apart, strongest against the player
    if (p.state === 'walk' || p.state === 'follow' || p.state === 'idle' || p.state === 'chat') {
      const ci = Math.floor(p.x / HC), cj = Math.floor(p.z / HC); let mx = 0, mz = 0; if ((p.tick & 1) === 0) for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let q = head[((i * 73856093) ^ (j * 19349663)) & (HG - 1)]; q >= 0; q = nextP[q]) { const o = pool[q]; if (o === p) continue; const dx = p.x - o.x, dz = p.z - o.z, d2 = dx*dx + dz*dz; if (d2 < .2 && d2 > 1e-6) { const d = Math.sqrt(d2), k = (.45 - d) * Math.min(.5, dt * 8) / d; mx += dx*k; mz += dz*k; }
        else if (d2 < 2.25 && p.state === 'walk' && (o.lead || o) !== p) { const d = Math.sqrt(d2), k = (1.5 - d) * Math.min(.2, dt * .7) / d; mx += dx*k; mz += dz*k; } }      // strangers keep a step apart when there is room
      if (ctx.mode === 'walk' && !ctx.driver) { const dx = p.x - ctx.player.x, dz = p.z - ctx.player.z, d = Math.hypot(dx, dz) || .01; if (d < .72) { const k = (.72 - d) * Math.min(1, dt * 12) / d; mx += dx*k; mz += dz*k; if (p.lookT <= 0) { watch(p, ctx.player.x, ctx.player.z, 1.6 + R() * 1.4); if (ctx.player.speed > 5 && R() < .6) p.jolt = .5; } } }
      if (mx || mz) { p.x += mx; p.z += mz; if ((p.lead || p).link) hold(p); else if (p.state === 'chat') { if (!nearChat(p)) { p.x -= mx; p.z -= mz; } } else { p.x -= mx; p.z -= mz; } }
    }
    movers.update(p);
    if (p.react || p.state === 'wall') { p.walkA = 0; p.sp = 0; return; }
    // facing and gait
    const dx = p.x - px, dz = p.z - pz, sp = dt > 0 ? Math.hypot(dx, dz) / dt : 0; p.sp += (sp - p.sp) * Math.min(1, dt * 12); if (p.state === 'fall') return; if (wantYaw === null && p.sp > .18 && Math.hypot(p.vx, p.vz) > .15) wantYaw = yawTo(p.vx, p.vz); if (wantYaw === null && p.wantYaw != null) wantYaw = p.wantYaw;
    let turn = 0; if (wantYaw !== null) { const e = wrap(wantYaw - p.yaw); if (Math.abs(e) > (p.sp > .3 ? .01 : .12) || p.turning) { p.turning = Math.abs(e) > .03; turn = clamp(e * 6, -4.2, 4.2) * dt; p.yaw = wrap(p.yaw + turn); } }
    const s = p.sp / p.scale, run = smooth(1.9, 2.6, s), C = (.52 + .55 * Math.min(s, 2.2)) * (1 - run) + (1.15 + .38 * s) * run, spin = Math.abs(turn) * .22; p.phase = (p.phase + (dt * s) / C + (p.sp < .25 ? spin : 0)) % 1; const tgtA = p.sp > .10 ? 1 : spin > .004 ? .55 : 0; p.walkA += (tgtA - p.walkA) * Math.min(1, dt * (tgtA ? 9 : 5)); p.C = C; p.run = run;
  }
  const nearChat = p => { const g = p.group; return g && Math.hypot(p.x - g.x, p.z - g.z) < g.r + .12; };
  // Two bodies cannot share a place. Fast ones pass their momentum on (and may take the other person down), slow ones just
  // stop against whoever is there. Returns the push in (bx, bz), applied by the caller through walls and cars.
  let bx = 0, bz = 0;
  function bump(p) {
    bx = bz = 0; const ci = Math.floor(p.x / HC), cj = Math.floor(p.z / HC);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (let q = head[((i * 73856093) ^ (j * 19349663)) & (HG - 1)]; q >= 0; q = nextP[q]) {
      const o = pool[q]; if (o === p || !o.on || o.hidden || Math.abs(o.y + (o.fl || 0) - p.y - (p.fl || 0)) > 1.3) continue;
      const dx = p.x - o.x, dz = p.z - o.z, d2 = dx*dx + dz*dz, min = o.state === 'fall' && p.state === 'fall' ? .58 : .46; if (d2 >= min*min) continue;
      const d = Math.sqrt(d2), nx = d > 1e-3 ? dx/d : Math.cos(p.id), nz = d > 1e-3 ? dz/d : Math.sin(p.id), over = min - d, closing = -((p.vx - o.vx)*nx + (p.vz - o.vz)*nz);
      if (o.state === 'fall') { bx += nx*over*.5; bz += nz*over*.5; if (closing > 0) { const k = closing * .6; p.vx += nx*k; p.vz += nz*k; o.vx -= nx*k; o.vz -= nz*k; } }
      else if (closing > 2.6 && o.y < .6) { const k = closing * .6; knock(o, o.vx - nx*k, o.vz - nz*k); p.vx += nx*k; p.vz += nz*k; }
      else { const fixed = o.script && !o.home || o.state === 'sit', k = fixed ? 1 : .5; bx += nx*over*k; bz += nz*over*k; if (!fixed) roam(o, -nx*over*.5, -nz*over*.5); if (closing > 0) { p.vx += nx*closing; p.vz += nz*closing; } }
    }
  }
  function shove(p, dt) { bump(p); solids.move(p, p.vx*dt + bx, p.vz*dt + bz); }
  function fall(p, dt) {                              // hit the ground, lie, sit up, crouch, stand: nothing worse ever happens
    if (p.held) { p.t = 0; p.sp = 0; p.walkA = 0; return; }      // on somebody's shoulder
    // whoever goes down lets go of the bicycle they were pushing: it falls beside them, a thing of its own (layers/traffic.js)
    if (p.prop === 'bike') { p.prop = null; bus.emit('bikedrop', { x: p.x, z: p.z, yaw: p.yaw, vx: p.vx, vz: p.vz }); }
    if (p.rag && p.thud && p.rag.t > .2 && Math.max(p.rag.x[1], p.rag.x[4], p.rag.x[7], p.rag.x[10]) - p.rag.floor[0] < .5 * p.scale) { p.thud = false; ctx.audio?.play?.('bodyFall', 1, p); }
    if (p.rag) { p.t = 0; p.sp = 0; health.landing(p); if (dolls.step(p, dt)) landed(p); return; }
    if (p.dead) return lieDead(p, dt);
    if (p.up) return rising(p, dt);
    p.t += dt * (p.quick && p.t > .7 ? 1.5 : 1);
    // in the air only drag; on the ground friction takes a fixed amount of speed every second (less while rolling over)
    let s = Math.hypot(p.vx, p.vz); const k = air(p) ? Math.max(0, 1 - dt * .12) : s > 0 ? Math.max(0, s - (p.spin ? .85 : 1.3) * G * dt) / s : 0; p.vx *= k; p.vz *= k;
    shove(p, dt);
    if (solids.hit > 4 && p.y < .3) { p.fy = Math.min(3, solids.hit * .25); p.y = Math.max(p.y, .05); p.t = Math.min(p.t, .5); p.spin = 1; }       // run into again while down
    if (air(p)) { p.fy = (p.fy ?? 1.2) - G*dt; p.y = Math.max(0, p.y + p.fy*dt); if (!p.y) { if (p.fy < -3.2) { p.fy *= -.12; p.y = .001; p.vx *= .55; p.vz *= .55; } else { p.fy = undefined; p.vx *= .7; p.vz *= .7; } } }
    s = Math.hypot(p.vx, p.vz); if ((s > .8 || p.y > .05) && p.t < 1) p.t = Math.min(p.t, .8);       // nobody starts getting up while still moving
    p.sp = 0; p.walkA = Math.max(0, p.walkA - dt*4); p.blend = p.t < .3 ? 6.5 : p.t < .7 ? 9 : 4.5; if (p.fallYaw !== undefined && p.t < 1.2) { const e = wrap(p.fallYaw - p.yaw); p.yaw = wrap(p.yaw + e * Math.min(1, dt * 7)); }
    if (p.spin && s > .7 && p.t > .25) { p.roll = (p.roll || 0) + s * dt / .24; } else if (p.roll) { const e = Math.ceil(p.roll / 6.2832 - .08) * 6.2832; p.roll += (e - p.roll) * Math.min(1, dt*6); if (Math.abs(e - p.roll) < .02) p.roll = 0; }
    const v = p.seed * 97 & 3; p.base = p.t < (p.y > .05 ? .5 : .16) ? POSE.flails[v] : p.spin && p.roll && s > .7 ? POSE.rolling : p.t < .7 + p.lie ? (p.onBack ? POSE.backs[v] : POSE.fronts[v]) : p.t < 1.7 + p.lie ? POSE.ground : p.t < 2.6 + p.lie ? POSE.crouch : POSE.stand; if (p.t > .35 + p.lie * .5) p.spin = 0;
    if (p.t > 3.5 + p.lie || p.quick && p.t > 2.75 + p.lie) recovered(p);
  }
  // the ragdoll has come to rest: the body is handed over to the lying pose, on the floor it ended up on
  function landed(p) {
    const x = p.rag.x; dolls.settle(p); p.body = x.slice(); p.vx = p.vz = 0; p.ghost = null;
    if (!p.own && geo.floor && p.fl < (geo.floor(p.x, p.z) || 0) - .6) below(p);
    if (p.dead) { p.still = true; p.up = null; } else p.up = { wait: p.quick ? .15 : p.lie, body: p.body, move: null };
  }
  // Fallen down an opening to a floor under the street: the walking network is not down there, so they stay on the floors
  // of that level (as whoever is set down there by the player does, carriedTo).
  const fallen = { floor: (x, z, who) => geo.floor(x, z, (who?.fl || 0) + .1), kept: true };
  function below(p) {
    p.own = fallen; p.place = 'fell'; p.deep = true; p.was = null; p.touched = clock; if (p.crowd) { p.crowd = false; crowd--; } if (!owned.includes(p)) owned.push(p);
  }
  dolls.onFull = landed;      // (no room for one more body: the stillest is left as it lies)
  // The dead do not get up: they come to rest and stay, and are still pushed about by whatever runs into them.
  function lieDead(p, dt) {
    p.sp = 0; p.walkA = Math.max(0, p.walkA - dt * 4); p.roll = 0;
    if (!p.still) {
      p.t += dt; const s0 = Math.hypot(p.vx, p.vz), k = air(p) ? 1 : s0 > 0 ? Math.max(0, s0 - 1.3 * G * dt) / s0 : 0; p.vx *= k; p.vz *= k; shove(p, dt);
      if (air(p)) { p.fy = (p.fy ?? 1) - G * dt; p.y = Math.max(0, p.y + p.fy * dt); if (!p.y) p.fy = undefined; }
      const v = p.seed * 97 & 3; p.base = p.t < .2 ? POSE.flails[v] : p.onBack ? POSE.backs[v] : POSE.fronts[v]; p.blend = 6;
      if (p.t > 1.8 && s0 < .2 && !air(p)) p.still = true; return;
    }
    p.vx = p.vz = 0;
    for (const m of movers.near(p.x, p.z, 7, near)) if (isVehicle(m) && !geo.apart?.(p, m) && Math.hypot(m.vx || 0, m.vz || 0) > .3 && onBox(m, p.x, p.z, .75)) {
      p.still = false; if (dolls.start(p, 0, 0, { h: .2, spread: .6, base: 0 })) p.rag.lying = true; else { p.t = .5; p.vx = m.vx * .5; p.vz = m.vz * .5; } return; }
  }
  function recovered(p) { if (p.lost?.length && !p.angry && !p.script) { p.blend = 7; p.roll = 0; p.fy = undefined; p.y = 0; p.vx = p.vz = 0; p.ghost = null; p.state = 'fetch'; p.t = 0; p.bend = 0; p.wantYaw = null; return; } if (p.angry && p.struck && !p.double) { p.blend = 7; p.roll = 0; p.fy = undefined; p.y = 0; p.vx = p.vz = 0; p.ghost = null; p.state = 'fist'; p.hipX = (OUTFITS[p.outfit].J || JOINTS[OUTFITS[p.outfit].sex]).hip * p.row[ROW.build]; const R0 = reactions.start(p); R0.t = .7; R0.in = .0001; return; } p.blend = 7; p.roll = 0; p.fy = undefined; p.y = 0; p.vx = p.vz = 0; p.ghost = null; if (p.home) goHome(p); else if (p.double) { p.state = 'script'; p.script = true; p.base = p.idle = POSE.stand; p.path = null; } else if (p.angry) { p.state = 'fist'; p.t = 3.4; p.base = p.struck ? POSE.guard : POSE.fist; p.gest = p.struck ? 0 : 3; } else rejoin(p); }
  // whoever leaves a vehicle is seen doing it (lib/alight.js): the same face and clothes as in the seat
  function dressAs(p, q) {
    const r = p.row, a = q.row; for (const i of [ROW.scale, ROW.build, ROW.head, ROW.skin, ROW.hair, ROW.top, ROW.bottom, ROW.shoe, ROW.accent, ROW.bag, ROW.flags, ROW.belly, ROW.style]) r[i] = a[i]; p.outfit = q.outfit; p.scale = q.scale; p.flags = q.flags; p.age = q.age; p.woman = q.woman; p.oname = q.oname;
  }
  function climbOut(p, e) {
    const v = e.v, look = ctx.riders?.look(v.dr || v); if (look) dressAs(p, look);
    const side = (e.x - v.x) * Math.cos(v.yaw) - (e.z - v.z) * Math.sin(v.yaw) < 0 ? -1 : 1;
    p.alight = alight.start(v, p, side, (e.pace || 3.6) > 2.5); p.alight.e = e; p.state = 'x'; p.fade = p.fadeTo = 1; p.ghost = v; p.y = 0;
    if (!v.t.two) ctx.audio?.play?.('door', .6, v);
    getOut(p, 0);
  }
  function getOut(p, dt) {
    const u = p.alight; p.vx = p.vz = 0;
    if (u.down) { if (alight.walkDown(p, u, dt)) p.alight = null; movers.update(p); return; }
    const v = u.v, e = u.e;
    if (v.burnt || Math.hypot(v.vx || 0, v.vz || 0) > 3.5) { p.alight = null; knock(p, (v.vx || 0) * .8, (v.vz || 0) * .8); return; }     // the vehicle is off with them
    const done = alight.step(u, dt); dolls.write(p, u.pts); p.vx = p.vz = 0; p.sp = 0; p.walkA = 0; movers.update(p); if (!done) return;
    p.alight = null; p.pose.set(POSE.stand); [p.x, p.z] = geo.keepFree(p.x, p.z, .25);
    const calm = (e.pace || 3.6) < 2.5; if (!v.t.two && calm) ctx.traffic?.driving?.board?.doors.push(v);      // in a fright the door is left open
    if (e.flee) flee(p, e.flee[0], e.flee[1], 7 + R() * 5, e.pace || 3.6);
    else if (e.angry) { p.angry = e.from ? [e.from[0], e.from[1]] : [v.x, v.z]; p.state = 'fist'; p.t = 4; }
    else flee(p, v.x, v.z, 8 + R() * 4, 3.6);
    if (p.state === 'x') rejoin(p);
  }
  // still on the ground, then up again (lib/getup.js); a vehicle over them or coming into them is dealt with first
  let risingP = null, risingMove = null;
  const risingWrite = pts => {
    const p = risingP, move = risingMove, x = p.x, z = p.z;
    dolls.write(p, pts); p.vx = p.vz = 0;
    const y = (p.fl || 0) + .5; if (!geo.free(p.x, p.z, .15, false, y) && geo.free(x, z, .15, false, y)) { move.shift[0] += x - p.x; move.shift[1] += z - p.z; p.x = x; p.z = z; }
  };
  function rising(p, dt) {
    const u = p.up, low = p.pose[K.drop] > .5; p.sp = 0; p.walkA = 0; p.vx = p.vz = 0;
    for (const m of movers.near(p.x, p.z, 7, near)) if (isVehicle(m) && !geo.apart?.(p, m) && onBox(m, p.x, p.z, low ? .75 : .3)) {
      const sp = Math.hypot(m.vx || 0, m.vz || 0);
      if (!low) { if (sp > 1.5 && m !== p.over) { p.over = m; knock(p, m.vx * .6, m.vz * .6, 0, { h: .5, spread: .5, base: .2, up: .6 }); return; } continue; }
      if (sp > .3 && dolls.start(p, 0, 0, { h: .2, spread: .6, base: 0 })) { p.up = null; p.rag.lying = true; }     // limp again, and the vehicle does the rest
      return; }                                          // nobody gets up with a vehicle over them
    if (u.wait > 0) { u.wait -= dt; p.pose[K.nod] += Math.sin(u.wait * 5 + p.seed * 9) * dt * .25; return; }
    u.move ||= standUp.start(u.body, p.scale, p.seed, p.force || 0, p.quick);
    risingP = p; risingMove = u.move; const done = standUp.step(p, u.move, dt, risingWrite);
    if (geo.floor) p.fl += (floorOf(p, p.x, p.z) - p.fl) * Math.min(1, dt * 3);      // onto the step under their feet
    if (done) { p.up = null; p.pose.set(POSE.stand); recovered(p); }
  }
  // ---- back to their place, for people with a part to play
  function goHome(p) {
    const h = p.home; p.ejected = false; if (h.go) return resume(p);
    p.state = 'return'; p.base = POSE.stand; p.gest = 0; p.blend = 7; p.vx = p.vz = 0; p.t = 8 + Math.hypot(h.x - p.x, h.z - p.z) * 1.5; p.back = null; p.bi = 0;
    if (!p.own && nav.blocked(p.x, p.z, h.x, h.z)) { const ok = n => n.L.length && nav.connected(n), a = nav.nearest(p.x, p.z, 14, n => ok(n) && !nav.blocked(p.x, p.z, n.x, n.z)), b = nav.nearest(h.x, h.z, 14, n => ok(n) && !nav.blocked(h.x, h.z, n.x, n.z)), r = a && b && nav.route(a, b); if (r) { p.back = []; for (const n of r) p.back.push(n.x, n.z); } }
  }
  function resume(p) {                                 // take up again whatever they were doing
    const h = p.home; p.home = p.back = null; p.state = 'script'; p.base = h.base; p.gest = h.gest; p.blend = h.blend; p.lockPose = h.lock; p.wantYaw = h.wantYaw; p.y = h.y; p.t = 10; p.vx = p.vz = 0; p.flags = h.flags; p.row[ROW.flags] = h.flags;
  }
  function back(p, dt) {
    const h = p.home; if (!h) return rejoin(p);
    // beaten up while at work: they keep away from their post until whoever did it has gone
    if (p.hp < 100) { if (health.near(p)) { p.vx = p.vz = 0; p.avx = p.avz = 0; p.base = POSE.stand; p.t = 8 + Math.hypot(h.x - p.x, h.z - p.z) * 1.5; return; } p.hp = 100; }
    if ((p.t -= dt) < 0) {                             // something is in the way: move them unseen, or else ease them through
      if (hiddenAt(p.x, p.z) && hiddenAt(h.x, h.z)) { p.x = h.x; p.z = h.z; return resume(p); }
      const k = Math.min(1, dt * 1.5); p.x += (h.x - p.x) * k; p.z += (h.z - p.z) * k; p.vx = p.vz = 0; if (Math.hypot(h.x - p.x, h.z - p.z) < .12) resume(p); return;
    }
    const w = p.back, via = w && p.bi < w.length; if (!via && Math.hypot(h.x - p.x, h.z - p.z) < 1) p.avx = p.avz = 0;        // the last steps go straight: dodging neighbours there only makes them circle the spot
    const d = toward(p, via ? w[p.bi] : h.x, via ? w[p.bi+1] : h.z, 1.3, dt); solids.move(p, 0, 0);
    if (via) { if (d < .5) p.bi += 2; } else if (d < .15) resume(p);
  }
  // ---- loose things flying about (lib/physics.js): heavy and fast enough they knock people down, else people jump clear
  const flying = b => {
    if (b.thrown === b.o) return;      // thrown by hand: layers/carry.js sees to whom it hits
    const sp = Math.hypot(b.vx, b.vz); if (sp < 2.5 || b.mass < 2 || b.py - b.hy > 1.8) return;
    const size = Math.max(b.hx, b.hy, b.hz) * .8, reach = size + .25, ahead = Math.min(6, sp * .5) + reach, hx = b.vx / sp, hz = b.vz / sp;
    for (let i = Math.floor((b.px - ahead) / HC); i <= Math.floor((b.px + ahead) / HC); i++) for (let j = Math.floor((b.pz - ahead) / HC); j <= Math.floor((b.pz + ahead) / HC); j++) for (let q = head[((i * 73856093) ^ (j * 19349663)) & (HG - 1)]; q >= 0; q = nextP[q]) {
      const p = pool[q]; if (!p.on || p.hidden || p.state === 'fall' || p.y > .8) continue;
      const dx = p.x - b.px, dz = p.z - b.pz, along = dx*hx + dz*hz; if (along < -reach * .5 || along > ahead || Math.abs(dx*hz - dz*hx) > reach) continue;
      if (along < reach + sp * .08 && b.mass * sp > 60) { const k = clamp(1.4 * b.mass / (b.mass + 50), .2, .85); knock(p, b.vx * k, b.vz * k, 0, { h: clamp(b.py - (p.fl || 0), .1, 1.7), spread: .35, base: .15, up: .4 }); if (!p.rag) lift(p, sp * k); stats.struck++; health.hurt(p, Math.min(90, b.mass * sp / 8), hx, hz, clamp(b.py - (p.fl || 0), .3, 1.7)); }
      else if (along > sp * .25 && p.seed < .75 && Math.sin(p.yaw)*hx + Math.cos(p.yaw)*hz > -.3) dodge(p, b.vx, b.vz, b.px, b.pz);      // only what is seen coming, with time to move
    }
  };
  // ---- arrivals and departures
  const old = (x, z) => inside(x, z, ring);
  // Only ordinary crowd members nobody is using or looking after may be trimmed: never scripted people, mission
  // people, the carried or held, anyone in a room or on a vehicle, or somebody reacting/fleeing/falling.
  const removable = p => p.lodUntil <= clock && p.crowd && p.on && p.fadeTo !== 0 && !p.script && !p.mission && !p.held && !p.own
    && !p.alight && !p.ghost && !p.ejected && !p.fromVehicle && !p.angry && !p.react && !p.double
    && !p.lead && (p.state === 'walk' || p.state === 'idle' || p.state === 'chat' || p.state === 'sit' || p.state === 'rise' || p.state === 'rejoin');
  // Who should go first when trimming: low-hotspot, far and out-of-sight people. Higher score = more disposable.
  function removalScore(p, fx, fz, hid) {
    const dx = p.x - fx, dz = p.z - fz;
    return 2 / hotspotWeight(p.x, p.z, hour) + Math.sqrt(dx * dx + dz * dz) / 60 + (hid ? 2 : 0);
  }
  // the few highest scores of a walk over the crowd, best first (equal scores: the one met first), without allocating
  const topP = new Array(8), topS = new Float64Array(8);
  const worst = (n, cap, s) => n < cap || s > topS[cap - 1];
  function keepTop(p, s, n, cap) { let i = n < cap ? n : cap - 1; while (i > 0 && s > topS[i - 1]) { topP[i] = topP[i - 1]; topS[i] = topS[i - 1]; i--; } topP[i] = p; topS[i] = s; return n < cap ? n + 1 : cap; }
  function refresh() {                                // expected crowd per chunk; one chunk per frame, or all after a jump
    chunkCount.clear();
    for (let i = 0; i < act.length; i++) { const p = act[i]; if (p.crowd && p.placed) { p.chunk = chunkKey(p.x, p.z); chunkCount.set(p.chunk, (chunkCount.get(p.chunk) || 0) + 1); } }
    let left = fresh > 0 ? 6 : 1; for (let ci = 0; ci < nav.list.length; ci++) { const ch = nav.list[ci]; if (ch.state < 2 || !ch.dirty) continue; ch.sum = 0; for (const n of ch.nodes) { n.d = n.L.length ? dens.at(n.x, n.z, n.old ??= old(n.x, n.z)) * n.w * hotspotWeight(n.x, n.z, hour) : 0; ch.sum += n.d; } ch.dirty = false; if (--left <= 0) break; }
    let s = 0, T = 0; const f = ctx.focus, mvf = speed > 1.2 ? moving : 0;
    for (let ci = 0; ci < nav.list.length; ci++) {
      const ch = nav.list[ci], dx = ch.i*100 + 50 - f.x, dz = ch.j*100 + 50 - f.z, d = Math.hypot(dx, dz);
      let near = ch.state === 2 && d < RANGE + 40 ? ch.sum * smooth(RANGE + 45, RANGE - 55, d) : 0;
      if (near && mvf) { const a = d ? (dx * dirX + dz * dirZ) / d : 0; near *= 1 + (a > 0 ? 1.6 : .5) * a * mvf; }   // while travelling, value the blocks ahead as much as the ones here
      s += near; ch.near = near * (.22 + Math.exp(-((d / 75) ** 2))); T += ch.near;
    }
    const L = peopleLimit(ctx); want = Math.max(L * (1 - Math.exp(-s * CROWD_CURVE[ctx.quality] / L)), movingPeopleMin(ctx, speed)); busy = s > want * 1.25; return T;
  }
  // Multiple arrival attempts in one frame use the same chunk weights. Prepare each chosen chunk once,
  // preserving node order and the seeded random draws even when a placement attempt fails.
  const arrivalWeights = new WeakMap();
  function choose(total) {
    const f = ctx.focus, sp = speed, fx = dirX, fz = dirZ, mvf = moving, far2 = (FAR - 6) * (FAR - 6);
    // No chunk gets more than about 35% of the wanted crowd while other chunks still have room; only when
    // every ready chunk is already full does the cap step aside (so a single ready block can still fill).
    const cap = Math.max(4, Math.ceil(Math.max(want, 1) * .35));
    let sum = 0;
    for (let ci = 0; ci < nav.list.length; ci++) {
      const ch = nav.list[ci];
      if (ch.near > 0 && (chunkCount.get(ch.i * 4096 + ch.j) || 0) < cap) sum += ch.near;
    }
    const capped = sum > 0;
    let r = R() * (capped ? sum : total);
    for (let ci = 0; ci < nav.list.length; ci++) {
      const ch = nav.list[ci];
      if (!(ch.near > 0) || (capped && (chunkCount.get(ch.i * 4096 + ch.j) || 0) >= cap) || (r -= ch.near) >= 0) continue;
      let cache = arrivalWeights.get(ch);
      if (!cache) { cache = { frame: -1, nodes: [], weights: [], sum: 0 }; arrivalWeights.set(ch, cache); }
      if (cache.frame !== frame) {
        cache.frame = frame; cache.nodes.length = 0; cache.weights.length = 0; cache.sum = 0;
        for (const n of ch.nodes) {
          if (!(n.d > 0)) continue;
          const dx = n.x - f.x, dz = n.z - f.z, d2 = dx*dx + dz*dz;
          if (d2 > far2) continue;
          let w = n.d;
          // Prefer the player's nearer streets without changing total crowd size or spawn visibility rules.
          // Still leave weight on every eligible distant node so adjacent streets remain populated.
          w *= 1 + .45 * Math.max(0, 1 - d2 / 10000);
          if (sp > 1.2) { const dd = Math.sqrt(d2) || 1, a = (dx * fx + dz * fz) / dd; if (a > 0) w *= 1 + 2.2 * a * mvf; }
          cache.sum += w; cache.nodes.push(n); cache.weights.push(w);
        }
      }
      if (!(cache.sum > 0)) return null;
      let q = R() * cache.sum;
      for (let ni = 0; ni < cache.nodes.length; ni++) if ((q -= cache.weights[ni]) < 0) return cache.nodes[ni];
      return null;
    }
    return null;
  }
  function around(x, z, r) { let n = 0; const i1 = Math.floor((x + r) / HC), j0 = Math.floor((z - r) / HC), j1 = Math.floor((z + r) / HC); for (let i = Math.floor((x - r) / HC); i <= i1; i++) for (let j = j0; j <= j1; j++) for (let q = head[((i * 73856093) ^ (j * 19349663)) & (HG - 1)]; q >= 0; q = nextP[q]) { const o = pool[q]; if (o.on && Math.floor(o.x / HC) === i && Math.floor(o.z / HC) === j && (o.x - x) ** 2 + (o.z - z) ** 2 < r*r) n++; } return n; }
  // room for a new company of radius r: nobody else close, and not a carpet of people all around
  const roomy = (x, z, r) => (!lightTarget || !light.nearby(x,z,r+GAP,lightNear).length) && !around(x, z, r + GAP) && around(x, z, 9) < 18;
  const reveal = (p, x, z) => { const see = !hiddenAt(x, z); p.fadeV = fresh > 0 ? 5 : see ? .7 : 3; };
  function link(p) { if (p.linked === stamp) return; p.linked = stamp; const h = hash(p.x, p.z); nextP[p.id] = head[h]; head[h] = p.id; }      // (a slot freed and taken again in one frame must not enter a chain twice)
  function arrive(total) {
    const n = choose(total); if (!n || n.dead || !n.L.length) return false; const d = Math.hypot(n.x - cam.x, n.z - cam.z), D = Math.hypot(n.x - ctx.focus.x, n.z - ctx.focus.z); if (D > FAR - 8) return false;
    if (!(fresh > 0 ? d > 2.2 : high ? d > 40 : hiddenAt(n.x, n.z) || d > 118) || !roomy(n.x, n.z, 0) || !nav.connected(n)) return false;
    const why = dens.kind(n.x, n.z, R()), room = peopleLimit(ctx) + 8 - crowd, roll = R();
    // benches and café chairs, when the street furniture layer offers them ({ x, z, yaw, type, state }: 0 = still standing)
    if (ctx.props?.seatsNear && !(ctx.weather?.rain > .15) && why !== 7 && roll < .34 && hour > 8 && hour < 24) { const l = ctx.props.seatsNear(n.x, n.z, 28); for (let k = 0; k < 4 && l.length; k++) { const o = l[Math.floor(R() * l.length)], side = o.type === 'bench' ? (R() < .5 ? 1 : 2) : 3; if ((o.sitters || 0) & side || o.state !== 0) continue;
      const off = side === 3 ? 0 : side === 1 ? -.36 : .36, x = o.x + Math.cos(o.yaw) * off, z = o.z - Math.sin(o.yaw) * off; if (fresh <= 0 && !hiddenAt(x, z) || around(x, z, .5) || ctx.sit?.mine(x, z)) continue; const p = take(why, { plain: 1, age: R() < .8 ? undefined : 2 }); if (!p) return false; p.prop = null; flag(p, PART.backpack, 0); place(p, x, z, o.yaw); sit(p, POSE.sit, 60 + R() * 200); p.seat = o; p.seatSide = side; o.sitters = (o.sitters || 0) | side; reveal(p, x, z); p.gest = R() < .4 ? 1 : 4; if (R() < .4) usePhone(p); link(p); return true; } }
    // friends standing in a circle, or sitting on the ground in squares and on the grass of parks
    const social = why === 7 ? 0 : why === 8 ? .72 : why === 1 ? .42 : why === 2 ? .45 : why === 4 ? .34 : why === 5 ? .50 : why === 6 ? .08 : .16; if (n.t !== 3 && n.t !== 5 && !(n.t === 0 && n.c < .9) && roll < social && n.c > 1.1) {
      let x = n.x, z = n.z, floor = false; if (hour > 9.5 && (why === 5 && R() < .75 || n.t === 2 && (why === 2 && R() < .45 || why === 4 && R() < .12))) { floor = true; if (why === 5) { const a = R() * 6.28, r = 4 + R() * 20; x += Math.cos(a) * r; z += Math.sin(a) * r; if (!geo.free(x, z, 1.5) || nav.off(x, z) || nav.road(x, z) < 1.5 || nav.nearest(x, z, 2)) return false; if (fresh <= 0 && !hiddenAt(x, z)) return false; } }
      const m = Math.min(room, n.c < 1.6 && !floor ? 2 : 2 + Math.floor(R() ** 1.6 * 4)), r = floor ? .72 + m*.09 : Math.min(n.c + .05, .40 + m*.075), g = { x, z, r, n: 0, talker: null, t: 0, life: 40 + R() * 130 }; if (m < 2 || !roomy(x, z, r)) return false; const a0 = R() * 6.28, drinks = (why === 8 || why === 1 && hour > 17.5) && !floor;
      for (let k = 0; k < m; k++) { const a = a0 + k * 6.283 / m + (R() - .5) * .3, p = take(why, { plain: 1, age: why === 8 ? 1 : why === 5 || R() < .9 ? undefined : 1, young: why === 8 }); if (!p) break; p.prop = null; place(p, x + Math.cos(a)*r, z + Math.sin(a)*r, 0); p.yaw = yawTo(x - p.x, z - p.z); p.group = g; g.n++; reveal(p, x, z); p.state = 'chat'; if (floor) { sit(p, R() < .6 ? POSE.ground : POSE.groundBack, g.life); p.group = g; } else if (drinks && p.age && R() < .75) { flag(p, PART.drink, 1); p.base = POSE.drink; } else { standFor(p, 0, null); p.state = 'chat'; } p.pose.set(p.base); link(p); } groups.push(g); return true; }
    const jog = why === 5 && R() < (hour < 10 || hour > 17 ? .30 : .12), play = why === 5 && !jog && hour > 9 && hour < 20 && R() < .22, p = take(why, why === 7 ? { plain: 1, age: 0 } : why === 8 ? { young: true, age: 1 } : play ? { plain: 1, age: 0 } : { jog }); if (!p) return false;
    if (why === 7) { p.school = rhythm.sample(n.x, n.z).nearest; p.schoolFlow = hour < 11.5 ? 1 : -1; if (R() < .8) flag(p, PART.backpack, 1); }
    let l = n.L[Math.floor(R() * n.L.length)]; if (p.school) { const dx = (p.school.x-n.x)*p.schoolFlow, dz = (p.school.z-n.z)*p.schoolFlow; let best = -Infinity; for (const q of n.L) { if (q.x) continue; const score = q.dx*dx + q.dz*dz; if (score > best) { best = score; l = q; } } } if (l.x) { drop2(p); return false; }
    const u = R() * .8, o = l.c * p.lat * .8; start(p, n, l); place(p, n.x + l.dx*l.len*u - l.dz*o, n.z + l.dz*l.len*u + l.dx*o, yawTo(l.dx, l.dz)); reveal(p, p.x, p.z); p.pose.set(p.base); p.vx = l.dx * p.v0; p.vz = l.dz * p.v0; p.sp = p.v0; p.walkA = 1; link(p);
    p.play = play; if (jog) p.prop = null; else if (!p.prop && p.job === '' && R() < .07 && p.age === 1) { p.phoneT = 20 + R() * 60; flag(p, PART.phone, 1); p.base = POSE.phone; }
    const with_ = why === 7 ? 1 + (R() < .45) : jog ? 0 : play ? Math.floor(R() * 3) : p.age === 0 ? 1 : R() < (why === 6 || why === 3 ? .18 : .40) ? 1 + (R() < .22) + (R() < .10) : 0; for (let k = 0; k < with_ && crowd < peopleLimit(ctx) + 4; k++) {
      const f = take(why, { plain: 1, young: why === 8, age: why === 7 ? (k === 0 ? 1 : 0) : play ? 0 : p.age === 0 ? 1 : p.age === 2 ? 2 : k && R() < .5 ? 0 : undefined, woman: k === 0 && R() < .62 ? !p.woman : undefined }); if (!f) break; f.prop = null; f.lead = p; f.state = 'follow'; f.offS = (k === 0 ? -1 : k === 1 ? 1 : 0) * (.56 + R()*.1) * (p.lat > 0 ? 1 : -1); f.offB = k === 2 ? -.8 : -.05 - R()*.15; f.fhx = f.fhz = undefined; f.link = l; place(f, p.x, p.z, p.yaw); f.x += -l.dz*f.offS + l.dx*f.offB; f.z += l.dx*f.offS + l.dz*f.offB; keep(f, l, null, null); movers.update(f); f.base = walkPose(f); f.pose.set(f.base); f.phase = R(); f.walkA = 1; reveal(f, f.x, f.z); f.vx = p.vx; f.vz = p.vz; if (p.age === 0 && !play) p.v0 = Math.min(p.v0, 1.1); else p.v0 = Math.min(p.v0, f.v0 + .1); link(f); }
    return true;
  }
  const drop2 = p => { movers.add(p); drop(p); }, groups = [];
  function sit(p, pose, t) { p.state = 'sit'; p.base = pose; p.t = t; p.pose.set(pose); p.gest = 0; }
  function usePhone(p) { p.phoneT = 1e9; flag(p, PART.phone, 1); p.poseMix = POSE.phone; }

  // ---- drawing: pose blending for everybody, then level of detail by distance
  const camF = ctx.camera.position.clone(), dogOwners = [], lodSel = new PeopleLod(MAX), lodRef = new Array(MAX);
  const nearestDog = (a, b) => a.dogDistance - b.dogDistance;
  function show(dt, now) {
    ctx.camera.getWorldDirection(camF); const c = ctx.camera, h = Math.hypot(camF.x, camF.z) || 1e-6, tanV = Math.tan(c.fov * Math.PI / 360), halfDiag = Math.atan(tanV * Math.hypot(1, c.aspect)), cosD = Math.cos(Math.min(1.5, halfDiag + .06)); fwdX = camF.x / h; fwdZ = camF.z / h; cosFov = Math.cos(Math.min(1.5, Math.atan(tanV * c.aspect) + .16)); high = ctx.mode === 'fly';
    ox = Math.round(ctx.focus.x / 64) * 64; oz = Math.round(ctx.focus.z / 64) * 64; view.begin(ox, oz); under.begin(ox, oz); props.begin(ox, oz); dogOwners.length = 0;
    const Q = ctx.quality, sun = Q > 1 && (ctx.lightDir?.y ?? 1) > .03; let mNear = 0, mAhead = 0; drawn = 0;
    // Level of detail is chosen for every visible candidate before drawing: deterministic by distance and persistent
    // lifetime identity (p.bid), 1.15x dead band, same caps (lib/people-lod.js). Whoever is drawn in view is remembered so
    // the soft trimmer leaves them alone for a short grace.
    lodSel.begin(Q);
    for (let i = 0, n = act.length; i < n; i++) {
      const p = act[i]; if (!(p.fade > 0 || p.fadeTo > 0)) continue;
      const dx = p.x - cam.x, dy = .9 + p.y - cam.y, dz = p.z - cam.z, d = Math.sqrt(dx*dx + dy*dy + dz*dz);
      if (d > FAR + 25 || !(d < 3 || (dx*camF.x + dy*camF.y + dz*camF.z) / d > cosD - 1.4 / d)) continue;
      const k = lodSel.add(p.bid, d, p.lodT, !!p.actor); if (k < 0) continue;
      lodRef[k] = p; p.visT = clock;
    }
    lodSel.solve();
    for (let k = 0, n = lodSel.count; k < n; k++) lodRef[k].lodT = lodSel.tier(k);
    for (let i = act.length - 1; i >= 0; i--) {
      const p = act[i], r = p.row; if (p.fade !== p.fadeTo) p.fade = p.fadeTo > p.fade ? Math.min(p.fadeTo, p.fade + dt * p.fadeV) : Math.max(p.fadeTo, p.fade - dt * p.fadeV); if (p.fade <= 0 && p.fadeTo === 0 && !p.hidden) { drop(p); continue; } if (p.fade <= 0) continue;
      const dx = p.x - cam.x, dy = .9 + p.y - cam.y, dz = p.z - cam.z, d = Math.sqrt(dx*dx + dy*dy + dz*dz), see = d < 3 || (dx*camF.x + dy*camF.y + dz*camF.z) / d > cosD - 1.4 / d; const rare = d > 45 || !see && d > 6, settle = rare && ((frame + p.id) & 3) !== 0;      // far off or out of view: posed one frame in four
      if (see) { if (d < 35) mNear++; if (d < 90 && dx * fwdX + dz * fwdZ > .35 * d) mAhead++; }
      if (!p.rag && !p.up && !p.alight && !p.still && (r[56] || r[57])) { r[56] = Math.abs(r[56]) < .02 ? 0 : r[56] * .8; r[57] = Math.abs(r[57]) < .02 ? 0 : r[57] * .8; }
      if (!settle && !p.rag && !p.up && !p.alight?.pts && !p.still && !p.posed && !p.react) { tgt.set(p.poseMix && p.state === 'sit' ? mixSit(p) : p.base); if (p.state === 'wall') wallStep(Math.min(1, p.t/p.wallDuration), tgt, p.wallDistance); if (p.brolly) { tgt[K.aRp] = .5; tgt[K.aRo] = .04; tgt[K.aRt] = .3; tgt[K.aRe] = 1.9; tgt[K.swR] = 0; } if (d < 45 || p.gest === 3) gesture(tgt, p.gest, now, p.seed, 1); if (p.lookT > 0 && p.look) { p.lookT -= dt * (d > 45 ? 4 : 1); const a = wrap(yawTo(p.look[0] - p.x, p.look[1] - p.z) - p.yaw); tgt[K.turn] = clamp(a, -1.15, 1.15); tgt[K.twist] += clamp(a, -1.6, 1.6) * .22; tgt[K.nod] *= .3; } if (p.jolt > 0) { p.jolt -= dt; tgt.set(POSE.startle); } else if (p.actor) p.actor(tgt, p);
        if (p.flinch > 0) { p.flinch -= dt; const f = Math.max(0, p.flinch / .45), k = f > .75 ? (1 - f) * 4 : f / .75, side = p.flinchSide;
          if (p.flinchY > 1.35) { tgt[K.nod] -= .8 * k; tgt[K.pitch] -= .3 * k; tgt[K.twist] += .55 * side * k; }      // the head snaps back
          else { tgt[K.pitch] += .6 * k; tgt[K.nod] += .35 * k; tgt[K.twist] += .3 * side * k; tgt[K.aRp] += .5 * k; tgt[K.aLp] += .5 * k; tgt[K.aRe] += .9 * k; tgt[K.aLe] += .9 * k; }      // doubled over, arms to the body
          if (f > .5) { const x = p.x + p.kx * dt * 1.5, z = p.z + p.kz * dt * 1.5; if (!geo.free || geo.free(x, z, .22)) { p.x = x; p.z = z; } } }
        if (p.roll) tgt[K.side] = 0; const k = Math.min(1, dt * p.blend * (rare ? 4 : 1)), q = p.pose; for (let j = 0; j < 30; j++) q[j] += (tgt[j] - q[j]) * k; if (p.roll) q[K.side] = p.roll; else if (q[K.side] > 3) q[K.side] = 0; }
      if (p.prop === 'dog' && d < 90) props.release(p, dt);
      if (p.prop === 'dog' && d < 90) { p.dogDistance = d; p.dogVisible = see; dogOwners.push(p); }
      if (!see || d > FAR + 25) continue; drawn++;
      if (geo.floor && !p.held && !p.rag && !p.up && (d < 40 || p.fl === undefined || ((frame + p.id) & 7) === 0)) rise(p, d < 40 ? dt : dt * 8); r[ROW.floor] = p.fl || 0; r[0] = p.x - ox; r[1] = p.y + (p.fl || 0); r[2] = p.z - oz; r[3] = p.yaw; r[4] = p.phase; r[5] = p.walkA; r[6] = p.cut ? -p.cut : p.C || .6; r[10] = p.run || 0; r[11] = Math.min(p.fade, high ? 1 : smooth(FAR + 6, FAR - 14, d)); if (geo.height && (p.held || ((frame + p.id) & 7) === 0)) ground(p);
      if (d < 55 && (p.hall === undefined || ((frame + p.id) & 7) === 0)) p.hall = !!geo.hallAt?.(p.x, p.z, p.y + (p.fl || 0));      // under a roof (San Petronio) the sun throws no shadow
      const lod = p.actor ? 0 : p.lodT; (p.deep ? under : view).draw(p.id, p.outfit, lod, !p.deep && sun && d < 55 && !p.hall); if (p.prop && p.prop !== 'dog') props.put(p, d, dt); }
    props.flee(dt); dogOwners.sort(nearestDog); for (const p of dogOwners) props.put(p, p.dogDistance, dt, p.dogVisible);
    props.dogHits();
    spill.update(dt); for (const it of spill.items) if (it.age > 90) { spill.remove(it); break; }
    if (lightTarget) drawLight();
    limbs.draw(dt, view, under, ox, oz, cam, camF);
    view.end(true); under.end(false); props.end();
    let ready = 0; for (let ci = 0; ci < nav.list.length; ci++) if (nav.list[ci].state === 2) ready++;
    metrics.count = act.length; metrics.want = Math.round(want); metrics.drawn = drawn; metrics.ahead = mAhead; metrics.near = mNear; metrics.speed = speed; metrics.moving = moving; metrics.chunks = nav.list.length; metrics.ready = ready; metrics.spawned = stats.spawned;
  }
  let drawn = 0; const sitMix = new Float32Array(NP); function mixSit(p) { sitMix.set(p.base); const q = POSE.phone; sitMix[K.aRp] = q[K.aRp]; sitMix[K.aRo] = q[K.aRo]; sitMix[K.aRt] = q[K.aRt]; sitMix[K.aRe] = q[K.aRe]; sitMix[K.hRt] = q[K.hRt]; sitMix[K.nod] = q[K.nod]; sitMix[K.aRe] = 1.35; return sitMix; }

  // ---- every frame
  function update(dt, now) {
    frame++; clock += dt; if ((rhythmSync -= dt) <= 0) { rhythmSync = 5; if (rhythm.sync(ctx)) for (let ci = 0; ci < nav.list.length; ci++) nav.list[ci].dirty = true; } const f = ctx.focus, off = high && cam.y > 260; pvx = dt ? (ctx.player.x - ppx) / dt : 0; pvz = dt ? (ctx.player.z - ppz) / dt : 0; if (pvx*pvx + pvz*pvz > 400) pvx = pvz = 0; ppx = ctx.player.x; ppz = ctx.player.z;
    const jx = f.x - lastX, jz = f.z - lastZ, jd = Math.hypot(jx, jz);
    if (jd > 60) fresh = 2.5;
    const moved = jd / (dt || 1);
    if (dt > 0 && jd < 25) { const k = Math.min(1, dt * 3); mvx += (jx / dt - mvx) * k; mvz += (jz / dt - mvz) * k; } else { mvx = 0; mvz = 0; }
    speed = Math.hypot(mvx, mvz); if (speed < .8) { mvx = 0; mvz = 0; speed = 0; } else if (speed > 45) { const k = 45 / speed; mvx *= k; mvz *= k; speed = 45; }
    moving = Math.min(1, speed / 5); if (speed) { dirX = mvx / speed; dirZ = mvz / speed; }
    lastX = f.x; lastZ = f.z; if (fresh > 0) fresh -= dt;
    if (!off && (moved < 90 || fresh > 0)) {
      // Plan the walking network around a point a little ahead when moving, so the next blocks are ready before they enter the view.
      const lead = Math.min(70, speed * 2.2), budget = fresh > 0 ? 3 : moving > .3 ? 1.05 : ctx.busy ? .5 : .9;
      const idle = nav.run(f.x + dirX * lead, f.z + dirZ * lead, budget); if (fresh > 0 && idle && crowd > want * .9) fresh = 0;
    }
    if (Math.abs((ctx.time ?? 12) - hour) > .08) { hour = ctx.time ?? 12; dens.setHour(hour); for (let ci = 0; ci < nav.list.length; ci++) nav.list[ci].dirty = true; }
    if ((vehT -= dt) <= 0) { vehT = .15; veh.length = 0; for (const m of movers.all) if (m.kind !== 'ped' && Math.abs(m.x - f.x) < FAR && Math.abs(m.z - f.z) < FAR && veh.length < 160) veh.push(m); }
    head.fill(-1); stamp++; for (let i = 0; i < act.length; i++) link(act[i]);
    // fast vehicles: jump out of the way, or be bowled over
    for (let i = 0; i < veh.length; i++) { const v = veh[i], s2 = v.vx*v.vx + v.vz*v.vz, mine = playerVehicle(v); if (s2 < (mine ? .25 : 5)) continue; const s = Math.sqrt(s2), hx = v.vx/s, hz = v.vz/s, R0 = v.hl + Math.min(45, Math.max(s*.85, mine ? 2 : 0)), ci = Math.floor((v.x - R0)/HC), ce = Math.floor((v.x + R0)/HC), cj = Math.floor((v.z - R0)/HC), cf = Math.floor((v.z + R0)/HC);
      wakeVehicle(v,s,hx,hz,R0,mine);
      for (let a = ci; a <= ce; a++) for (let b = cj; b <= cf; b++) for (let q = head[((a * 73856093) ^ (b * 19349663)) & (HG - 1)]; q >= 0; q = nextP[q]) { const p = pool[q]; if (!p.on || p.state === 'fall' || p.y > .6 || v === p.ghost) continue; const dx = p.x - v.x, dz = p.z - v.z, al = dx*hx + dz*hz, ac = Math.abs(dx*hz - dz*hx); if (al < -v.hl || al > R0 || ac >= v.hw + (mine ? .75 : .45) || geo.apart?.(p, v)) continue; if (s2 >= 5 && ac < v.hw + .22 && al < v.hl + .25) { if (mine) scare(9); hitByVehicle(p, v.vx, v.vz); } else if (ac < v.hw + (mine ? .75 : .45) && p.state !== 'dodge' && al < v.hl + Math.max(s*.8, 2)) dodge(p, v.vx, v.vz, v.x, v.z, s2 < 5); } }
    ctx.physics?.moving?.(flying, 2.5);
    // A player who has just hurt someone, crashed or smashed things is feared for a few seconds; ordinary driving is not.
    if (dangerT > 0) { dangerT -= dt; if ((frame & 3) === 0) { const P = ctx.player; for (let k = act.length - 1; k >= 0; k--) { const p = act[k]; if (p.fleeT > 0 || p.state === 'fall' || p.state === 'dodge' || p.state === 'wall' || (p.script && !p.reactive) || p.y > .6) continue; const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < 11) watch(p, P.x, P.z, 2); if (d < 6 && R() < .24) flee(p, P.x, P.z, 2.5 + R() * 3.5, 3.6); } } }
    // Whoever is far off or out of view lives at a lower rate, with the time they missed handed to them in one go
    for (let i = act.length - 1; i >= 0; i--) { const p = act[i]; if (!p) continue; const k = p.own ? 1 : pace(p, dt); if (k > 1 && (frame + p.id) % k) { p.owed += dt; continue; } const owed = dt + p.owed; p.owed = 0; step(p, owed < .12 ? owed : .12); }
    health.update(dt); limbs.update(dt); blood.update(dt); letBack();
    for (let i = groups.length - 1; i >= 0; i--) { const g = groups[i]; if (g.n < 1) { groups.splice(i, 1); continue; } if ((g.t -= dt) <= 0) { g.t = 2.5 + R() * 6; let k = Math.floor(R() * g.n); g.talker = null; for (const p of act) if (p.group === g && k-- === 0) g.talker = p; for (const p of act) if (p.group === g && p.state === 'sit') p.gest = p === g.talker ? 1 : 2; } if ((g.life -= dt) <= 0) { let L = null; for (const p of act) if (p.group === g && p.state === 'chat') { p.group = null; g.n--; flag(p, PART.drink, 0); rejoin(p); L = p; } if (!L) g.life = 5; } }
    const total = refresh(); if (off) { for (const p of act) if (p.crowd) p.fadeTo = 0; }
    else { const before = stats.spawned; let tries = fresh > 0 ? 60 : 5 + Math.round(Math.min(12, speed * .55)); const until = performance.now() + (fresh > 0 ? 2.5 : 1); while (tries-- > 0 && crowd < want) { arrive(total); if (performance.now() > until) break; }      // newcomers in small doses, whatever is missing comes next frame
      // Over the wanted crowd, or in crowded quarters far unseen people make room for nearer ones: trim first the
      // low-hotspot, far and hidden ones (never anyone scripted, in a mission, held or on a vehicle), fading out
      // whoever is still in view so nobody pops away, and dropping the hidden ones at once.
      if ((frame & 3) === 0 && act.length) {
        const over = crowd > want * 1.12 + 4, tries = over ? 8 : busy ? 1 : 0, relief = over && crowd > want * 1.45 + 8;
        if (tries) {
          // one walk over the crowd for the few most disposable; the line of sight (the dear part) only for who would get in
          let n = 0;
          for (let i = 0; i < act.length; i++) {
            const p = act[i]; if (!removable(p) || !canTrim(p, clock, relief)) continue;
            if (lightTarget && p.lodUntil>clock) continue;
            const dx = p.x - f.x, dz = p.z - f.z, d2 = dx * dx + dz * dz;
            if (!over && d2 <= 7000) continue;
            const s = removalScore(p, f.x, f.z, true);
            if (!worst(n, tries, s) || over && d2 <= 900 && !hiddenAt(p.x, p.z)) continue;
            n = keepTop(p, s, n, tries);
          }
          for (let k = 0; k < n; k++) {
            const best = topP[k]; if (!best.on || demoteLight(best)) continue;
            if (best.fade > .05 && !hiddenAt(best.x, best.z)) { best.fadeTo = 0; best.fadeV = 2.2; if (relief) break; } else drop(best);
          }
        }
      }
      if (act.length) { for (let k = 0; k < 3; k++) { const p = act[Math.floor(R() * act.length)]; if (removable(p) && canTrim(p, clock, false) && (p.state === 'walk' || p.state === 'idle') && around(p.x, p.z, 2.5) > CLUMP && hiddenAt(p.x, p.z)) { drop(p); break; } } }
      // While travelling fast, unseen walkers left behind are released in small batches, so the crowd can follow the
      // road ahead instead of lingering around a point the viewer has already passed; the emptiest spots go first.
      let culled = 0;
      for (let i = act.length - 1; i >= 0; i--) {
        const p = act[i]; if (!p || !removable(p)) continue;
        const rx = p.x - f.x, rz = p.z - f.z;
        if (rx * rx + rz * rz > FAR * FAR) drop(p);
      }
      if (moving > .3 && speed > 4) {
        let n = 0;
        for (let i = 0; i < act.length; i++) {
          const p = act[i]; if (!removable(p)) continue;
          const rx = p.x - f.x, rz = p.z - f.z; if (rx * dirX + rz * dirZ >= -28) continue;
          const s = removalScore(p, f.x, f.z, true);
          if (worst(n, 4, s) && hiddenAt(p.x, p.z)) n = keepTop(p, s, n, 4);
        }
        for (let k = 0; k < n; k++) { const best = topP[k]; if (best.on && !demoteLight(best)) drop(best); }
      }
      const born = stats.spawned - before; if (born && ctx.perf?.mark) ctx.perf.mark('spawn', born); }
    advanceLight(dt, total);
    lightStats.active = light.count;
    show(dt, now);
  }
  let ppx = 0, ppz = 0;
  // every how many frames somebody takes a step: in view close by, or with something happening to them, every one
  function pace(p, dt) {
    if (p.state === 'fall' || p.state === 'dodge' || p.state === 'wall' || p.state === 'fist' || p.held || p.alight || p.react || p.rag || p.y > 0) return 1;
    const dx = p.x - cam.x, dz = p.z - cam.z, d2 = dx*dx + dz*dz; if (d2 < 144) return 1;
    const along = dx * fwdX + dz * fwdZ;
    if (p.fleeT > 0) {
      // A panic can involve the whole crowd. Only ordinary solitary walkers far behind both
      // the camera and player can alternate updates; collision detection still runs each frame.
      // Stay at full frequency on crossings, during scripted actions and on already slow frames.
      const playerDX = p.x - ctx.player.x, playerDZ = p.z - ctx.player.z;
      if (dt <= .06 && d2 > 3600 && playerDX*playerDX + playerDZ*playerDZ > 3600 && along < 0 && !high &&
          !p.script && !p.lead && !p.group && !p.link?.x && !p.next?.x && (p.state === 'walk' || p.state === 'idle')) return 2;
      return 1;
    }
    if (along > 0 && along * along > cosFov * cosFov * d2) return d2 < 3600 ? 1 : d2 < 12100 ? 2 : 3;
    return d2 < 625 ? 2 : 4;
  }

  // ---- a fallen person picked up, carried and let go of (layers/carry.js, lib/shoulder.js). While held they are posed
  // by the carrier, not simulated: their ragdoll is kept (it cannot run out when they are let go of) with its points on
  // the pose, so that letting go carries straight on from what is being drawn.
  function takeUp(p) {
    if (!p.on || spared(p) || p.hidden || p.state !== 'fall') return false;
    if (!p.rag && !dolls.start(p, 0, 0, { h: .5, spread: .5, base: 0 })) return false;
    p.up = null; p.still = false; p.ghost = null; p.roll = 0; p.fy = undefined; p.vx = p.vz = 0; p.landing = 0; p.rag.lying = true; p.held = true; return true;
  }
  // where the carrier has taken them: `place` has the floors there ({ floor, room, deep }, see CONTRACT.md), null is the
  // city's ground. Those a layer had lent (p.own) are not handed back: they stay where they are put down
  function carriedTo(p, place) {
    if (!p.on || p.place === place) return; p.place = place; const out = p.own?.out || p.gone;
    if (p.held) p.home = p.back = null;      // (taken elsewhere: there is no going back to where they stood)
    if (place) { p.own = { floor: place.floor, room: place.room, frame: place.frame, out, kept: true }; p.deep = !!place.deep; p.gone = null; const c = place.frame?.(); p.was = c ? [c.x, c.z, c.turn] : null; p.touched = clock; if (!owned.includes(p)) owned.push(p); }
    else if (p.own) { p.own = null; p.deep = false; p.gone = out; if (!p.crowd) { p.script = false; p.crowd = true; crowd++; } }
  }
  const placeJoints = (p, out) => dolls.place(p, out);
  // pts: the points of the pose, raised by ten metres so that the ragdoll's own floor does not flatten them
  function posed(p, pts) { const r = p.rag; if (!r) return; for (let i = 0; i < 39; i++) r.x[i] = r.o[i] = i % 3 === 1 ? pts[i] - 10 : pts[i]; p.t = 0; movers.update(p); }
  // the carrier as others see them (photo mode): a figure whose joints are given
  function figure(p, pts) { dolls.write(p, pts); p.vx = p.vz = 0; p.wantYaw = p.yaw; p.posed = true; movers.update(p); }
  function letGo(p, vx, vy, vz) {
    p.held = false; if (!p.on || !p.rag) return; const s = Math.hypot(vx, vz);
    dolls.fling(p, vx, vy, vz); p.t = 0; p.state = 'fall'; p.vx = vx; p.vz = vz; p.force = s; p.lie = s > 1 ? 1.4 + R() * 1.2 : .5 + R() * .6;      // thrown, they stay down longer
    if (s > 4) p.landing = (s - 3) * 8;                                    // hurt when they come down, not in mid air
    if (s > 2 && !p.dead) { stats.knocked++; bus.emit('pedhit', { x: p.x, z: p.z, vx, vz, woman: p.woman, age: p.age }); }
  }

  const stay = p => { if (p.up && !p.up.move) p.up.wait = Math.max(p.up.wait, .5); };

  // ---- figures other layers draw and move by themselves (travellers below the station, passengers of the trains). The
  // moment something could reach one of them it becomes a person of this crowd, so everything that happens to people happens
  // to them; left alone and unhurt it goes back to its layer, unchanged.
  const sources = ctx.figures ||= [], owned = [];      // (filled by layers loaded before and after this one)
  function promote(fig) {
    if (free.length < 12) return null;
    const p = take(3, { script: 1, plain: 1, age: 1 }); if (!p) return null;
    const q = fig.look, r = p.row, a = q.row; for (const i of [ROW.scale, ROW.build, ROW.head, ROW.skin, ROW.hair, ROW.top, ROW.bottom, ROW.shoe, ROW.accent, ROW.bag, ROW.flags, ROW.belly, ROW.style]) r[i] = a[i];
    p.outfit = q.outfit; p.scale = q.scale; p.flags = q.flags; p.age = q.age; p.woman = q.woman; p.oname = q.oname;
    p.own = fig; p.deep = !!fig.deep; p.reactive = true; p.prop = null; p.x = fig.x; p.z = fig.z; p.yaw = fig.yaw; p.fl = fig.fl;
    p.pose.set(fig.pose); p.base = p.idle = Float32Array.from(fig.pose); p.lockPose = true; p.state = 'idle'; p.t = 1e9; p.fade = 1; movers.add(p); ground(p);
    const c = fig.frame?.(); p.was = c ? [c.x, c.z, c.turn] : null; p.touched = clock; owned.push(p); fig.out?.(true); return p;
  }
  // (y: a height of the thing that reaches them, over the local ground; outside: spare those inside a car of a train)
  function wake(x, z, r, y, outside) {
    for (const p of owned) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) p.touched = clock;
    for (const s of sources) s(x, z, r, y, promote, outside);
  }
  // those aboard a train go where it goes
  function ride(p) {
    const c = p.own.frame(), [x0, z0, t0] = p.was; if (c.x === x0 && c.z === z0 && c.turn === t0) return;
    const a = Math.cos(t0), b = Math.sin(t0), C = Math.cos(c.turn), S = Math.sin(c.turn);
    let dx = p.x - x0, dz = p.z - z0, lx = dx * a - dz * b, lz = dx * b + dz * a; p.x = c.x + lx * C + lz * S; p.z = c.z - lx * S + lz * C; p.yaw += c.turn - t0;
    if (p.rag) for (let i = 0; i < 39; i += 3) {
      const rx = p.rag.x, ro = p.rag.o;
      dx = rx[i] - x0; dz = rx[i + 2] - z0; lx = dx * a - dz * b; lz = dx * b + dz * a; rx[i] = c.x + lx * C + lz * S; rx[i + 2] = c.z - lx * S + lz * C;
      dx = ro[i] - x0; dz = ro[i + 2] - z0; lx = dx * a - dz * b; lz = dx * b + dz * a; ro[i] = c.x + lx * C + lz * S; ro[i + 2] = c.z - lx * S + lz * C;
    }
    // A sidestep is relative to the moving carriage, just like its return point.
    if (p.state === 'wall') {
      dx=p.wallX-x0; dz=p.wallZ-z0; lx=dx*a-dz*b; lz=dx*b+dz*a;
      p.wallX=c.x+lx*C+lz*S; p.wallZ=c.z-lx*S+lz*C;
      dx=p.tx-x0; dz=p.tz-z0; lx=dx*a-dz*b; lz=dx*b+dz*a;
      p.tx=c.x+lx*C+lz*S; p.tz=c.z-lx*S+lz*C;
      p.wallYaw+=c.turn-t0; if (p.wantYaw!=null) p.wantYaw+=c.turn-t0;
    }
    // the spot they go back to after a fright is in the car too
    const h = p.home; if (h) { dx = h.x - x0; dz = h.z - z0; lx = dx * a - dz * b; lz = dx * b + dz * a; h.x = c.x + lx * C + lz * S; h.z = c.z - lx * S + lz * C; h.yaw += c.turn - t0; if (h.wantYaw !== null && h.wantYaw !== undefined) h.wantYaw += c.turn - t0; }
    p.was[0] = c.x; p.was[1] = c.z; p.was[2] = c.turn; movers.update(p); ground(p);
  }
  function letBack() {
    for (let i = owned.length - 1; i >= 0; i--) {
      const p = owned[i];
      if (!p.on || !p.own) { owned.splice(i, 1); continue; }
      // (held, the carrier takes them along: the car's own motion counts only from where they are let go)
      if (p.held) { if (p.was) { const c = p.own.frame(); p.was[0] = c.x; p.was[1] = c.z; p.was[2] = c.turn; } continue; }
      if (p.own.lost?.() || !p.own.kept && p.hp >= 100 && !p.dead && p.state === 'idle' && !(p.fleeT > 0) && clock - p.touched > .5 || p.state !== 'fall' && !p.dead && clock - p.touched > 25 && hiddenAt(p.x, p.z)) { owned.splice(i, 1); drop(p); continue; }
      if (p.was) ride(p);
    }
  }
  // ---- for the other layers (see CONTRACT.md)
  function handle(p) {
    const gen = p.gen, here = () => p.on && p.gen === gen;
    return { get x() { return p.x; }, get z() { return p.z; }, get alive() { return here(); }, person: p,
      bare() { if (here()) flag(p, PART.glasses, 0); },      // no glasses: up close, a face to talk to
      stepDown(x, z, h) { if (!here() || p.dead) return; p.fade = p.fadeTo = 1; p.alight = alight.stepDown(p, x, z, h); alight.walkDown(p, p.alight, 0); },      // off a bus or a tram
      walkTo(x, z) { if (!here()) return Promise.resolve(); p.resolve?.(); p.lockPose = false; p.wantYaw = null; const w = []; if (nav.blocked(p.x, p.z, x, z)) { const ok = n => n.L.length && nav.connected(n), a = nav.nearest(p.x, p.z, 14, n => ok(n) && !nav.blocked(p.x, p.z, n.x, n.z)), b = nav.nearest(x, z, 14, n => ok(n) && !nav.blocked(x, z, n.x, n.z)), r = a && b && nav.route(a, b); if (r) for (const n of r) w.push(n.x, n.z); } w.push(x, z); p.path = w; p.pi = 0; if (p.home) p.home.go = true; else { p.state = 'script'; p.t = 8 + Math.hypot(x - p.x, z - p.z) * 2; } return new Promise(r => { p.resolve = r; }); },
      setPose(n) { if (!here() || p.dead && !p.home) return; if (n === 'fall') { knock(p, p.vx, p.vz); return; } if (n === 'shoot') { flag(p, PART.phone, 0); p.idle = POSE.shoot; } if (n === 'crouch' || n === 'carry') p.idle = POSE[n]; const pose = n === 'stand' ? p.idle : n === 'sit' ? POSE.sit : n === 'walk' ? POSE.stand : POSE[n] || p.idle, h = p.home; if (h) { h.lock = n === 'sit'; h.gest = 0; h.base = pose; return; } p.lockPose = n === 'sit'; p.gest = 0; p.state = 'script'; p.base = pose; },
      set(x, z, yaw, y = 0) { if (!here()) return; const h = p.home; if (h) { h.x = x; h.z = z; h.y = y; if (yaw !== undefined) h.yaw = h.wantYaw = yaw; return; } if (p.dead) return; p.x = x; p.z = z; p.y = y; if (yaw !== undefined) { p.yaw = yaw; p.wantYaw = yaw; } p.vx = p.vz = 0; movers.update(p); },       // carry a passenger along
      face(yaw) { if (!here()) return; if (p.home) p.home.wantYaw = yaw; else p.wantYaw = yaw; }, show(v) { if (!here() || !v && p.dead && health.near(p)) return; p.hidden = !v; p.fadeTo = v ? 1 : 0; p.fadeV = 4; }, remove() { if (!here()) return; if (p.dead && health.near(p)) { p.orphan = true; return; } p.hidden = false; if (p.fade > .05 && !hiddenAt(p.x, p.z)) { p.fadeTo = 0; p.fadeV = 2.5; } else drop(p); },
      release() { if (!here()) return; p.script = false; p.home = null; if (p.dead) return; p.crowd = true; crowd++; p.wantYaw = null; if (p.state !== 'fall' && p.state !== 'dodge') rejoin(p); } };                       // done with this person: they walk away and join the crowd
  }
  function spawn({ x, z, yaw = 0, seed, age, why = 3, reactive = true, student = false, crowd = false, me = false, character = null, immortal = false, name = null }) {
    if (free.length < 12) return null;
    const own = character ? characterOutfit(character) : -1; if (character && own < 0) return null;      // still on the way: ask again, never a stand-in
    if (crowd) {                                    // an ordinary member of the crowd: walks, chats, fears and flees like everyone else
      if (around(x, z, GAP)) return null;      // somebody is already there: the caller tries another time or place
      const p = take(why, { plain: 1, age, student }); if (!p) return null; p.layer = true;
      p.prop = null; p.talkName = name; place(p, x, z, yaw); link(p); p.yaw = yaw; p.wantYaw = yaw; reveal(p, x, z); p.fadeV = hiddenAt(x, z) ? 5 : 1.5; rejoin(p); return handle(p);
    }
    const p = take(why, { script: 1, plain: 1, age: age ?? (seed !== undefined && seed % 1 < .12 ? 2 : undefined), student }); if (!p) return null; p.layer = true; if (me) asPlayer(p, p.row, ROW); if (own >= 0) asCharacter(p, p.row, ROW, own); p.talkName = name; p.script = true; p.immortal = !!immortal; p.reactive = !immortal && reactive !== false; p.prop = null; p.state = 'script'; const r = own >= 0 ? (p.woman ? .1 : .75) : R(); p.idle = r < .3 ? POSE.hipL : r < .55 ? POSE.hipR : r < .7 ? POSE.pockets : r < .8 ? POSE.crossed : POSE.phone; if (p.idle === POSE.phone) flag(p, PART.phone, 1); p.base = p.idle; p.pose.set(p.base); place(p, x, z, yaw); p.wantYaw = yaw; p.fadeV = hiddenAt(x, z) ? 5 : 1.5; link(p); return handle(p);
  }
  // A little circle of people standing and talking around (x, z): same chat state, gestures, turn-taking and panic as the crowd's own groups.
  function spawnGroup({ x, z, yaw = 0, seed, size = 3, why = 2, age = 1, student = true, radius } = {}) {
    if (free.length < 12) return [];
    // anchor the circle on the walking network (like the crowd's own groups) so that when the chat ends or danger comes they can rejoin and run
    const want = Math.max(2, Math.min(5, Math.round(size))), r = radius ?? .44 + want * .065;
    const node = nav.nearest(x, z, 16, n => n.L.length && roomy(n.x, n.z, r) && nav.connected(n)); if (!node) return [];      // (away from the other companies)
    const gx = node.x, gz = node.z, a0 = seed !== undefined ? (seed * 2.399) % 6.283 : R() * 6.283;
    let pos = [];
    for (let attempt = 0; attempt < 3 && pos.length < 2; attempt++) {
      pos = [];
      for (let k = 0; k < want; k++) { const a = a0 + k * 6.283 / want + (attempt ? (R() - .5) * .35 : 0), px = gx + Math.cos(a) * r, pz = gz + Math.sin(a) * r; if (geo.free(px, pz, .28) && !tracks.blocked(px, pz, .55)) pos.push([px, pz]); }
    }
    if (pos.length < 2) return [];
    const g = { x: gx, z: gz, r, n: 0, talker: null, t: 2 + R() * 4, life: 80 + R() * 160 }, made = [], out = [];
    for (const [px, pz] of pos) {
      const p = take(why, { plain: 1, age, student }); if (!p) break; p.layer = true;
      p.prop = null; place(p, px, pz, 0); p.yaw = yawTo(gx - p.x, gz - p.z); p.wantYaw = p.yaw; p.group = g; g.n++; reveal(p, gx, gz);
      standFor(p, 0, null); p.state = 'chat'; p.pose.set(p.base); link(p); made.push(p); out.push(handle(p));
    }
    if (made.length < 2) { for (const p of made) { p.group = null; drop(p); } return []; }
    g.talker = made[Math.floor(R() * made.length)]; groups.push(g); return out;
  }
  // For tests: 0 not on a roadway, 1 crossing it, 2 along the edge of a street without pavement, 3 where nobody should be
  const whereRoad = p => { if (nav.road(p.x, p.z) > -.05) return 0; const q = p.lead || p, l = q.link, m = q.prev, n = q.next; if (!l || p.state === 'dodge' || p.state === 'fall' || p.state === 'rejoin') return 1; if (l.x || m?.x || n?.x && q.go) return 1; const e = k => k && (k.a.t === 3 || k.b.t === 3); return e(l) || e(m) || e(n) ? 2 : 3; };
  const health = new Health({ ctx, blood, act, dolls, stats, K, POSE, R, hiddenAt, knock, resume, drop, rejoin, movers, scare, panic, flee, flag, PART, nocrowd: p => { if (p.crowd) { p.crowd = false; crowd--; } } });
  // «Sangue: No» washes everybody; the blood on the ground goes by itself (lib/blood.js)
  onGore(level => { if (level === 'off') for (const p of act) p.row[ROW.blood] = 0; });
  health.severed = (p, bits, dx, dz, how) => limbs.spawn(p, bits, dx, dz, how);
  ctx.people = { limbs, lightStats, wakeLight, demoteLight, lightActors: light.actors, lightRaycast: (x,y,z,dx,dy,dz,r) => light.count ? light.raycast(x,y,z,dx,dy,dz,r) : null, promoteLight, around, wake, adopt: promote, boot, blow, spawn, spawnGroup, drop, aimPunch, aimZone, dropkick, hurt: (p, amount, dx, dz, h, how) => health.hurt(p, amount, dx, dz, h, how), blood, whereRoad, punch, hitByVehicle, nudge, panic, hold: takeUp, carriedTo, stay, joints: placeJoints, posed, figure, letGo, motion: (p, out) => dolls.motion(p, out), slow: (p, k) => { if (p.rag) dolls.slow(p, k); }, metrics, get count() { return act.length; }, get drawn() { return drawn; }, get want() { return want; }, list: act, nav, view, stats, POSE, flag, PART, knock, update, take, place, pool,
    dogsNear: () => props.near(), shotDog: (q, dx, dz) => { if (props.strike(q.g, q.p, dx * 2, dz * 2, 1.6)) { q.g.hits = 3; return true; } return false; },
    audit(opts) { const only = !!opts?.crowdOnly; let walls = 0, posts = 0, road = 0, edge = 0, crossing = 0, stuck = 0, n = 0; for (const p of act) { if (only && !p.crowd) continue; n++; if (geo.inBuilding(p.x, p.z)) walls++; if (!p.seat && nav.post(p.x, p.z, 1) < .05) posts++; const w = whereRoad(p); if (w === 1) crossing++; else if (w === 2) edge++; else if (w === 3) road++; if (p.stuckN > 2) stuck++; } return { n, walls, posts, road, edge, crossing, stuck, want: Math.round(want), tris: Math.round(view.tris), calls: view.calls + props.calls, nodes: nav.nodes }; } };
  // Wake people up behind the loading screen
  hour = ctx.time ?? 12; dens.setHour(hour); fresh = 3; lastX = ctx.focus.x; lastZ = ctx.focus.z; const T0 = performance.now(); while (performance.now() - T0 < 2500 && !nav.run(ctx.focus.x, ctx.focus.z, 30)) await new Promise(r => setTimeout(r, 0));
  if (lightTarget) prewarm(ctx, view.group);
  return update;
}
