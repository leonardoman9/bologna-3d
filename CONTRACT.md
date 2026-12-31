# Shared interfaces between layers

A layer is `layers/x.js` exporting `async add(ctx)`, returning an optional `update(dt, now)`. Every layer below must work when any other optional one is missing (`ctx.x?.y`).

**Available on ctx**
- `scene, camera, renderer, THREE, uniforms.uNight` (0 day..1 night), `time` (hours), `setTime(h)`, `quality` (0 phone, 1 slow, 2 normal; may drop at run time), `touch`, `mode` ('walk'|'fly'), `focus` (Vector3 the detail is centred on).
- `json(name)` fetches `data/name.json`. `tiles.ensure(x,z,r)`, `tiles.ready(x,z)`, `tiles.subs` (loaded 500 m tiles), `ctx.detail.push(function*(tile, group, entry){...})` builds per-tile detail: yield often; geometry in `group` is disposed automatically; set nothing global without `entry.off` cleanup. If you need `entry.off`, chain the existing one.
- `geo`: `free(x,z,r)`, `move(x,z,dx,dz,r)`, `inBuilding`, `wallDistance`, `streetDistance`, `roads.near(x,z,r)` ({a,b,s}), `addPost`, `addWall`, `ceiling(x,z)`, `fronts` (whole facades; `walls` is street level only).
- `player` {x, z, yaw, lift, speed}. `placePlayer(x,z,yaw)`, `look(yaw,pitch)`.
- `audioMix` (lib/audio-mix.js): every source of music asks it its share (`now().phone|cab|street|venue`, times its own volume). A venue or musician says how loud it is here (`venue(id, level)`); an audio context of one's own is handed over (`own(ac)`) so that the menu and the hidden tab stop it. New rules go there and in piani/audio-conflitti.md.
- audio volumes (`lib/audio-settings.js`): four saved percentages (0..100) — `sfx` (effects and ambience), `vehicles` (engines, tyres, horns), `music` (phone music and venue music), `radio` (phone and car radios) — keys `bologna-vol-sfx|vehicles|music|radio`. `ctx.audio.bus(name)` gives the gain node of a bus (null before the audio starts), `ctx.audio.setEnabled(on)` turns the sound on or off (`bologna-muted`), and `volume(name)` / `onVolumes(fn)` let a source follow changes live. Other layers connect their own nodes to `ctx.audio.bus(name) || ctx.audio.output`.
- `movers` (lib/shared.js): register every moving thing within simulation range: `{x,z,yaw,hw,hl,vx,vz,kind:'car'|'moto'|'bike'|'bus'|'tram'|'ped', ref}`; call `movers.update(o)` after moving it, `remove` when gone; `near(x,z,r,out)` to look for obstacles.
- `actions`: push a function returning `{label, dist, run}` or null; the nearest is offered on the E key and as a tap button (walk mode only).
- `driver`: set to `{update(dt,input), leave(), key?(code)}` to take over the player (driving, riding). `input` = {x: right, y: forward, run, brake (Space), yaw, pitch (mouse look)}. In update move `ctx.player.x/z` and place the camera. `leave()` must set `ctx.driver = null` and call `placePlayer` on a free spot. E is not handled while driving: handle it with `ctx.actions`-independent `key('KeyE')`; controls passes only Shift/Space to `key`, and E goes to `ctx.driver.key` too.
- First person (`layers/firstperson.js`, last in `LAYERS`): the body, the cockpits (`lib/fp-cockpit.js`) and the phone in the hand (`lib/fp-kit.js`). A vehicle type has `t.view` (the player's eyes) next to `t.eye` (the drawn driver's); `ON.COCKPIT` in `v.flags` makes the fleet shader open the car's own rough inside. A new way of moving the player needs nothing to get the phone; give the driver `get sitting()` for a seated body.
- `bus` events: emit/on. `'impact'` {x, z, r, vx, vz, mass, by}: something heavy hit this spot (props break, people jump or fall). `'eject'` {x, z, yaw, vx, vz}: a driver was thrown out (people layer shows it); with `flee: [x, z]` and `pace` they get out on their own feet and walk or run away from there. `'bang'` {x, z, r}: a shot or an explosion, the drivers within r are frightened (`lib/traffic-react.js`). `'horn'` {x, z}.
- Real collisions emit `'crash'` {x, z, nx, nz, speed, kind, wall, post, vehicle, mass}; the destruction and audio layers use this to show local damage and play sound. `ctx.audio?.play(kind, intensity?, {x,z}?)` plays a short effect.

**Provided by one layer for the others**
- weather: `ctx.weather` {rain, snow, wet (0..1), grip, covered(x,z), set(name|'auto', instant)}; `ctx.weatherCrowd` scales the walkers wanted. Every lit material is wetted and snowed on automatically (lib/weather-surface.js); geometry under a building footprint stays dry.
- people: `ctx.people.spawn({x,z,yaw,seed?,age?,why?,student?,reactive?,crowd?})` -> handle `{x, z, walkTo(x,z) -> Promise, setPose('stand'|'walk'|'sit'|'fall'), show(bool), remove()}`; at most a few hundred in total, returns null when full. Spawned people react to vehicles, punches and flying things like everybody else, then go back and resume; while that lasts `handle.person.home` is set (do not drive their `y` or pose then; `set/setPose/walkTo/face` are remembered for later). `why: 2` = university/students look (young, casual, backpacks); `student: true` forces the young-student look (`lib/people-look.js`); scripted people are reactive by default: they panic/flee, dodge and look around like everyone else, then go back to their post (`reactive: false` opts out); `crowd: true` spawns an ordinary crowd walker instead of a scripted person (walks, chats, flees). `ctx.people.spawnGroup({x,z,size?,seed?,why?,age?,student?,radius?})` -> array of handles standing in a talking circle anchored on the walking network (chat gestures, turn-taking, panic, then joins the crowd).
- people: life and death (`lib/people-health.js`, blood in `lib/blood.js`: marks dry in about two minutes and old ones go when out of sight; stains on a person are `p.row[ROW.blood]`, 0..1). `ctx.people.hurt(person, amount, dx, dz, h, how)` takes health off (100 in all; two reports of one blow within .35 s count once). The dead keep their slot and their handle (`person.dead`, `handle.alive` stays true), are cleared far from the player, and a scripted one is put back at its post once the player has gone. Children (`age === 0`) are never hurt or knocked down. A layer must not drive a person whose `state` is not `'script'`.
- people: `ctx.people.hitByVehicle(person, vx, vz)` handles actual vehicle contact; `ctx.people.punch(yaw, pitch, move)` (move: a key of `MOVES` in lib/fp-fight.js) selects a visible person within arm's reach and returns whether the strike connected; the reaction of who stays standing is lib/hit-react.js.
- traffic: `ctx.signals.state(x,z,yaw)` -> 'green'|'amber'|'red'|null for a vehicle approaching at that spot; `ctx.signals.canWalk(x,z)` -> bool; `ctx.traffic.clearAhead` not needed: use movers.
- far traffic (by night): `ctx.carPoints` (layers/effects.js) is one group of light points for the lamps of far cars, filled on every frame by `layers/traffic.js`: the real ones (`lib/car-lamps.js`) and the pretend ones (`lib/far-traffic.js`, data `data/traffic-far.bin`). `ctx.farTraffic` is the latter; `Traffic.adopt(...)` and `FarTraffic.take(v, d)` swap a car between the two.
- effects: `ctx.lights.add({x,y,z,color,intensity,radius,night:true})` -> handle {x,y,z,intensity,on,setColor(c),remove()}: write x/y/z to move it. Optional: yaw + spread (radians) = beam, glow = halo size in metres (default 0; give one only where a lamp is modelled at that spot).

**Budgets** at quality 2 on a MacBook (60 fps at 2880x1800 must hold; today the city alone uses about half the frame): each layer at most 1.5 ms CPU per frame, 60 draw calls (instancing, merged geometry), 250k triangles, no allocation per frame, no per-frame shadow redraws of the whole city (`renderer.shadowMap.autoUpdate` is false; moving things use blob shadows). Hitches over 25 ms are bugs. Quality 0 and 1 must scale counts down.

**First use:** a mesh that only appears on an event (debris, flames, a broken thing) is made ready with `prewarm(ctx, object)` (lib/prewarm.js) a few seconds after loading: `renderer.compileAsync` alone does not build the GPU pipelines, so the first real draw would still stall. Shader errors are read only with `?debug` in the address.

**Look:** warm, stylised, consistent with the existing shaders; no external assets, no libraries, no copyrighted logos; everything procedural. Plain ES modules, no bundling. Comments explain why, in English.

# Everything is like the street (owner's rule)

Inside a building the game behaves exactly as outside. This holds for every existing and future room:
- **You run and jump indoors**, at the street's speeds. A layer that walks the player itself sets `ctx.driver = {kind: 'walk', update, leave, key?, seated?}` and uses `input.speed` (metres per second, already including Shift / Caps Lock / slow walk). layers/controls.js adds the jump on top of the camera and `player.lift`; expose `get seated()` if one can sit, so that Space stands up instead of jumping. A room whose floors are not the city's (below the street, above it, on stairs) also exposes `floors()`: `{ floor(x, z, person), room?(x, z, person), deep }`, `floor` as height over the local ground, `deep` if drawn with what is below, and `frame()` -> `{x, z, turn}` if the room moves (a train: whoever is left there travels with it). Whoever is carried there is set down or thrown onto those floors (`ctx.people.carriedTo`); it returns the same object each time, not a new one. Without it, a carrier below the street gets the floors of `geo.floor(x, z, y)`, or one level with their feet where the engine knows none.
- **Hand-drawn arcades break too**: a place that draws its own columns gives `layers/colonne.js` their runs (`theatreArcade`, `giacomoArcades`, `scaravilliArcades`), draws one wall a bay so a bay can be carved out, and leaves no collision where it draws no column.
- **Furniture and objects are physical**: run into them and they move. No fake static things, no invisible walls left where a thing used to stand (no fixed blocker or post for something loose). Only architecture is fixed (walls, columns, counters and machines built into the room, bolted theatre seats), plus memorials, which stay as they are.
- Use lib/indoor.js. `registerProp(ctx, object3d, { mass })` for a thing that is its own Object3D (keep it out of the room's merged mesh; its geometry carries `aGround` if the room is not at terrain level). `carveProps(ctx, roomGroup, specs)` for pieces already merged into a room mesh or instanced (lists in lib/indoor-places.js): same look, no extra draw calls. Options: `onMove` / `onReset` (e.g. whoever was sitting there gets up and leaves), `walls: false` for rooms off street level, `room(x, z, floorY)` to keep things inside their floor.
- Cost: bodies exist only near the walker, stay fixed until first touched, sleep again afterwards; things return home once the walker is far away. The layers do not step anything: layers/loose.js calls `ctx.indoorProps.update`.

## Everything breaks (owner's rule, for the whole world)
Every object anywhere (streets, interiors, underground, past and future places) breaks, as far as it can without bugs:
nothing left hanging, no invisible wall where something was, nothing falling through a floor. One physics for all, never
one written for a single place: `registerProp` / `carveProps` (`lib/indoor.js`), street furniture (`layers/streetlife.js`),
glass (`lib/panes.js`), walls (`lib/breach.js`). Only what holds something up stays whole: there are no protected
zones, memorials break like everything else.

## Destruction can be switched off (`lib/damage-switch.js`)
Whatever takes structure away or marks it (walls, floors, slabs, the street, towers, hand-made places, columns, balconies)
asks `destructionOn()` and, when it is off, answers as if there were nothing there to take. A new way of breaking the
city must ask too. Props, glass, signs, awnings and pipes still break; blasts, injuries, fire and vehicle damage are the same.

## What is seen is what stops (breaches, `test/breach-ghost.mjs`)

Drawing and collision of a broken wall come from the same openings of the same surface; anything that makes one must keep these:
- Collision keeps every part the drawing keeps, however thin the outline cuts it (`solidIntervals` reads the wall in strips and drops none for being low).
- A partition is drawn with the holes of the surfaces on its own line only, each clipped (never squashed) to that surface's ends. Only an outside wall takes holes from the facade standing further out.
- Damage only takes collision away: never outside the heights of the wall of the map it replaces, and no new wall on a face of a house of the map where the map has none (arcades, passages).
- A broken edge (brick section, rim) exists only where drawn material is left next to it, a few centimetres outside its hole.

## Hidden things sleep (`lib/matrix-sleep.js`, test/matrix-sleep.mjs)

The per-frame matrix walk leaves out the hidden children of the scene (and of the pigeons' holder): their `matrixWorld`
is refreshed when first seen hidden and then only every 32 walks. Code that reads the `matrixWorld` of something that may
be hidden, and that may have moved since, calls `updateWorldMatrix` (or `updateMatrixWorld`) on it first. A walk over the
whole scene that needs the hidden too calls `THREE.Object3D.prototype.updateMatrixWorld.call(scene)`.

## Levels (below the street, or cut into it)

Heights here are metres over the local ground (0: the street), the layers' flat coordinates.
- `geo.floor(x, z)` is the street's floor. `geo.floor(x, z, y)` is the floor of whoever is at height `y`: the highest one not over `y + .75`; over an opening there is no street floor. A wrapper of `geo.floor` passes `y` on and leaves deep answers alone.
- Whatever lies below the street declares a storey: `geo.addStorey({ has(x, z), floor(x, z, y), cut?(x, z), hit?(x, y, z, px, py, pz), blast?, fall?(x, z, floor) })`. `floor`: its highest floor not over `y + .75`, or null; `cut`: the street is open here; `hit`: what something flying from (px, py, pz) runs into (walls, ceilings, masonry); `blast`: break it there; `fall`: take down a walker standing over an opening.
- `geo.below(x, z, y)`: the storey holding a point under the street, or null. Rockets, bullets, loose things and dropped items use it; never the camera.
- Walls, posts and buildings have a height: `geo.addWall(a, b, kind, building, y0, y1)`; without `y0`/`y1` they stand in the street and do not reach under -1.5. `geo.move`, `geo.free` and `geo.wallDistance` take the height as their last argument (none: the street).
- `otherLevel(floor, y, deep)` (lib/geo.js): is something on another level than a blow.
- Still on their own path: vehicles below the street (`geo.under`, `geo.vfloor`, `v.deep`) and the rooms that walk the player themselves (`driver.kind: 'walk'`).

## Steps and ways in (owner's rule, for every place, past and future)

- **Every step, platform or raised floor must be in `geo.floor`** (`geo.addSurface` / `geo.addFloor`, or `geo.roadFloor` for decks).
  Drawing a step without telling `geo.floor` makes wheels and bodywork sink into it. Nothing else is needed: `lib/treads.js`
  poses every vehicle on the real surface wheel by wheel, stops it against a riser taller than it can climb (about 25 cm for
  a car, 12 cm for a city bus), carries loose things on the steps and stops walkers at a high one. Do not add per-place code.
- A level below or above the street that vehicles drive on goes through `geo.vfloor` / `geo.floorFor`.
- **Thresholds of 25 cm or less** are climbable by cars; anything taller at an entrance needs a ramp or counts as closed to cars.
- **Entrances are tried with vehicles**: a way in is either wide enough to drive through and out again, or what closes it is
  breakable (`post.snap = { need }`, or a wall with `canopy`/`need` as in `lib/canopy-break.js`; set `wall.off` when it goes).
  A wall that is removed must take its drawing with it; a drawing that is removed must take its wall with it.  A room vehicles may be inside is listed in `geo.walkIn`.
- `post.snap` is shared: a layer that listens to `crash` must check that the object is its own.
- Under wheels a flight of steps is one even slope (`ramp` in `lib/treads.js`): use it, not `geo.floor`, for whatever rolls.
- Check a new place with `tools/check-steps.js` (from the browser console): it lists drawn steps `geo.floor` does not know.

# Trains
`ctx.trains.run` (lib/train-run.js) is the timetable; `ctx.trains.drive` (lib/train-drive.js) the trains at the player's hands: `take(run, end)` (end: -1 western cab, 1 eastern), `exit()`, `run`, `held`. While driving `ctx.driver.kind === 'train'`. A train's walls go with it (`geo.moveWall(wall, ax, az, bx, bz)`): nothing may remember where one was. Cars are `ctx.trains.cars` with `x, z, turn` of this frame.

# Terrain (hills)

The terrain layer adds real elevation. Everybody else keeps working in flat coordinates: **y = height above the local ground**.
- The vertex position of every mesh is lifted by the ground height at its world x/z inside the shared Three.js shader chunks (`project_vertex`, `worldpos_vertex`, shadows), and the camera is lifted the same way just before rendering. So layers must NOT add the elevation themselves.
- Custom `ShaderMaterial`s must build their position with the standard chunks (`#include <common>`, `<begin_vertex>`, `<project_vertex>`, plus `<worldpos_vertex>` if needed) or they will float. Screen-space effects and the sky dome are exempt: set `material.userData.noTerrain = true`.
- Long flat shapes (roads, lane lines, rails, wires, kerbs) need a vertex at least every 12 m or so to follow the slope; large polygons need interior points.
- `ctx.geo.height(x, z)` gives the elevation in metres relative to Piazza Maggiore (0 until the terrain layer exists: call it as `ctx.geo.height?.(x, z) ?? 0`). Use it only for physics and tilt: car pitch and roll, uphill effort, tram and bus pitch.

# Props
`ctx.props.solidNear(x,z,r)` lists breakable things `{x,z,r,mass,hold,type,yaw}` (`hold` = momentum in kg m/s that breaks it); `ctx.props.seatsNear(x,z,r)` lists seats. Bus event `'propbreak'` {x,z,type,speed}.
`ctx.props.hit(prop,vx,vz,power,vehicle?)` applies a collision impulse (with a vehicle, lib/impact.js settles the momentum on both sides: never scale its speed again); `ctx.props.bikesNear(x,z,r)` returns bicycles still in racks and `ctx.props.takeBike(prop)` reserves one for conversion into a rideable vehicle.

# Momentum
lib/impact.js is the one law for a vehicle meeting a loose thing: `collide()` gives an impulse only while the two are closing and takes it off the vehicle, so several systems may look at one contact. A `'crash'` of kind `'post'` carries `need` and the vehicle: whoever drops the post (lib/fallers.js) sets `e.taken`. Heavy things falling or thrown onto a vehicle damage it once per blow (lib/lying.js `falls`).

# Fire and blast
`ctx.fire` (layers/fire.js): `blast(x, z, {source, own})` = an explosion (lib/vehicle-fx.js calls it); `molotov(x, z, {floor, deep, vehicle, power})` = a Molotov's burning fuel (pool, splashes and what stands close catches); `light({kind: 'fuel', x, z, y, r, fuel})`, `lightTree(post)`, `lightProp(record)`, `fireCar(vehicle, fuse, chain, incident)`; `fires`, `stats`. `ctx.hurt.hit(amount, dx, dz, blow)` hurts the player (never kills). `ctx.props.char(o)` and `ctx.felling.char(post)` leave a thing burnt. `ctx.people.panic(x, z, r, t)` makes people run from a spot. The explosion also emits `'impact'` with `by: 'explosion'`: layers that settle the blast themselves ignore it.

# Carrying by hand
layers/carry.js (`ctx.carry`: `holding`, `target`, `pace`, `noRun`, `jump`, `key(code)`, `release()`). Nothing to register: whatever is a body of lib/physics.js, a prop of lib/indoor.js, a standing light street prop or a fallen person can be picked up. An action with `alt: 'g'` gives way on E to any other action there and takes that key instead. A thrown body has `body.thrown === body.o` while it flies (people.js leaves its blows to carry.js); a held one `body.carried === body.o` (lib/lying.js leaves it alone). A fallen person (not a child) goes over the right shoulder (lib/shoulder.js): posed, not simulated, while held; `ctx.people.hold`/`joints`/`posed`/`letGo`. `ctx.carry.dip` and `ctx.carry.arms` tell lib and layers how far the knees are bent and how many arms are busy.

# Lying things
`ctx.loose` (lib/lying.js) lists every knocked object, snapped post and sizeable piece at rest. A pool made by `createPhysics` takes part by setting `pool.onWake(body)` (take the thing back among the moving ones); call `ctx.loose?.forget(o)` when it disappears or stands again. layers/loose.js runs it after vehicles and people have moved: vehicles (from `ctx.movers`, `m.veh` = the vehicle) and walkers wake and push them, or are held back by heavy ones.

## People (the realistic avatars)
A person is still drawn as `OUTFITS[p.outfit]` moved by the 15 bones of `lib/people-shader.js`, from the same row of numbers. Avatars are extra `OUTFITS` entries with `av`, `J` (their own shoulder and hip half-widths), `tex` and `geo` (`lib/people-avatars.js`): use `o.J || JOINTS[o.sex]`. New animations are written as poses or joint points, as before, never for a particular model. To add or re-bake avatars: `tools/bake-people.py` (Blender), then `cwebp -q 80 -alpha_q 90 -exact` on each atlas.

## Weapons and craters
- A weapon is one module plus one entry in `ARMOURY` (`layers/weapons.js`): `{ id, name, ammo, owned(), create(ctx) → { ready, fire(), update(dt, up) } }` (see `lib/weapon-bazooka.js`). `ctx.weapons`: `current`, `armed`, `drawn`, `fire()`, `reload()`, `select(id)`, `cycle(step)`. The Magnum has six rounds and 200 in all, as has the bazooka (no infinite ammunition in this pre pre alpha); switching weapons or occupying the hands cancels a reload.
- `ctx.craters.make(x, z, radius)` digs the street and the floors indoors (`lib/craters.js`): a room broken open (`geo.holes`) or a place one walks into (`geo.walkIn`), at the height of its own floor, raised ones too, as wide as walls and columns allow. It refuses protected places, closed buildings, porticoes and passages, bridges, raised paving outdoors and floors below the street (places with storeys of their own). A material that draws ground must go through `ctx.craters.holes(material)` or it covers the holes; indoor floors are cut by the craters themselves (plain flat meshes, within a few centimetres of the floor). The slab under a house (`kind: 'ground'`) is never holed. Loose props over a crater fall into it; indoor craters are filled again with the mending (`ctx.menders`) or when the room is walled up.
- `ctx.fire.blast(x, z, { own, source, power, height })` and `ctx.fire.scar(...)` for the soot on a wall that does not open.

## Mappa
La mappa e la minimappa mostrano sempre tutti i posti visitabili o entrabili con l'edificio evidenziato (tinta ambra, bordo arancio). Una sola convenzione: niente stelle o altri segni. Ogni nuovo luogo va registrato in `lib/visitabili.js` o con `registerVisitable`.

Chi è seduto su un arredo che si muove si alza (lib/indoor.js): nessuna persona deve sparire o restare a mezz'aria.

# Missions

`layers/missions.js` (optional, `ctx.missions`, `ctx.messages`) runs missions written as data. A new mission is a file in
`lib/story/` exporting its definition, listed in `MISSIONS` of `lib/story/index.js` (with `CONTACTS` and `MESSAGES`): **the
engine is not changed for a mission**. Rules in `lib/missions.js` (no DOM, testable with node), format below. Demo of every
feature: `test/missione-demo.js`; checks: `node test/missioni.mjs`.

```js
export default {
  id: 'consegna', title: 'Titolo',                  // the id is kept in the save: never rename it
  questline: 'pizza-mafia',                        // optional journal group id (QUESTLINES in lib/story/index.js)
  requires: ['altra'],                              // missions already completed
  when: { hours: [10, 14] },                        // any further condition
  repeat: false,                                    // true: can be done again; runs are counted in the save
  start: {                                          // how it is offered; none: only by proposal, effect or ctx.missions.accept
    at: [x, z], label: 'Parla', r: 2.2, dialog: 'offerta', person: { seed: .3 },   // a marker, E, then the conversation
    // message: { from: 'tizio', text: '…', replies: [{ text: '…', effects: [{ start: 'consegna' }] }] },   // or a text message
    // auto: true,                                  // or by itself as soon as it can (not with repeat)
  },
  dialogues: { offerta: [ /* nodes */ ] },
  steps: [ /* objectives, in order */ ],
  ride: { at, yaw, type: 'scooter', model, paint },  // a vehicle parked there once the mission is under way
  onStart: [], onComplete: [], onFail: [],          // effects
};
```

**Objectives** (`id`, `type`, `text` for the HUD; optional `if` condition (else skipped), `next` (an id, `'end'`, or
`(api) => id`; default: the following one), `limit` seconds (with `soft: true` running out does not fail: it adds one to `api.vars.late`), `person`, `enter` effects, `do` effects when done):

| type | needs | done when |
|---|---|---|
| `goto` | `at`, `r` (3), `vehicle`: `'foot'`, `'two'` or any | the player gets there |
| `pickup` | `at`, `items: { kind: 'pizza' \| 'box', n }`, `dialog?`, `label?` | E on foot (and the conversation ends well) |
| `deliver` | `at`, `items?` (default all), `dialog?` | the same; what is carried is handed over |
| `talk` | `at`, `dialog?` | the same |
| `choose` | `dialog` | the conversation comes up by itself (E brings it back after Esc) |
| `message` | `message` (object or id) | it is answered; with no `replies`, read |
| `custom` | `begin(api)`, `tick(api, dt)`, `end(api)`, `on: { busEvent: (api, e) => … }` | `tick`/`on` returns `'done'` (or `'fail'`) |
| `stops` | `stops: [{ id, at, r?, label?, text?, dialog?, person?, take? (1; 0 = nothing), do? }]`, `on?` | E at each, in any order; the last one closes the objective |

A step with `route: false` has its markers but no way drawn to them on the maps. Stops done and time left are saved. The
clock of a `limit` waits while a conversation is open and while the game is paused.

`at` is `[x, z]` in metres or `(ctx) => [x, z]`. `person` is what `ctx.people.spawn` takes (plus `pose`): somebody standing
there while the player is near. A step on another storey than the street is not told apart: only `x, z` count.

**Conversations**: a list of nodes read in order. `{ id?, who, text, if?, set?, effects?, goto?, end?, stop?, choices? }`,
`choices: [{ text, if?, set?, effects?, goto?, end?, stop? }]` (nine at most). `who` in lower case is a contact's id,
otherwise it is shown as written. `end` closes as done; `stop` closes as not done (a refusal). `set` and `effects` take
effect only when the conversation ends as done: Esc or `stop` change nothing.
Dialogue nodes built with `dialogue(t, prefix, who, base)` in `lib/story-text.js` also pick up extra numbered lines written
in the mission's Markdown file (`offerta.1b`, `porta1.1b`, …) and insert them in order without changing the mission code.
A `## Dialogo: <id>` block written with the script syntax in `DIALOGHI.md` (`who: text` lines, indented choices, `[fine]`/
`[stop]`/`[se ...]`/`[set ...]`, `tu:` for the player) replaces that dialogue's old numbered lines automatically; the parser
turns it into these nodes, with each speaker change driving the close-up in `lib/talk.js`.

**Conversations on screen** (`lib/mission-ui.js`, `lib/talk.js`): nothing to write in a mission, it follows from the
nodes. Each line is typed letter by letter; E, Enter, Space or a tap complete it, the next one goes on (choices show when
the line is complete). The speaker of a line is found from `who`:
- the id of a character with a face of their own (`CHARACTERS` in `lib/people-avatars.js`: `marco`, `silvia`): that
  character, if within 12 m;
- anybody else (a name, or a contact without a model): the `person` standing where the conversation takes place (the
  offer's, the objective's, the stop's). Nobody there: the view stays as it is.

The speaker turns to the player and the camera moves to a close-up of them (across to the next when the speaker changes,
back when the conversation ends, Esc included; closer if a building's wall is in the way). While the line is typed they
talk with their hands (recorded gestures, `lib/talk-data.js`, `tools/bake-talk.py`) and move their mouth after the letters
(jaw weights of each avatar in `models/people/mouth.json`, `tools/bake-people.py --mouth`: **re-run it after adding or
re-baking an avatar**); otherwise they listen. The mission's people and the story's characters turn their head to the
player passing within 3.5 m. The close-up replaces the camera only while the frame is drawn (`ctx.shot.before/after` in
`main.js`): layers keep seeing the player's camera, and whatever hangs from the camera (arms, boxes, phone) is not drawn
in the shot. `ctx.shot`: `speaker`, `weight` (0 player's view … 1 close-up), `mouth`. A layer that drives a person's pose
for a scene of its own sets `person.actor = (targetPose, person) => …`.

**Conditions**: `(api) => bool`, or `{ choice: 'k', is: v }`, `{ done: id }`, `{ has: weaponId }`, `{ night: true }`,
`{ hours: [from, to] }`, `{ not }`, `{ all: [] }`, `{ any: [] }`.

**Effects** (objects in a list, each may carry `if`; or a function of `api`): `{ pay: 8 }`, `{ dock: 2.5 }`,
`{ set: { k: v } }`, `{ weapon: id }`, `{ give: { kind, n } }`, `{ take: true | n }`, `{ message: {…} | id }`,
`{ notify: {…} }` (lib/notify.js), `{ time: hour }`, `{ emit: busEvent }`, `{ start: missionId }`, `{ goto: stepId }`,
`{ complete: true }`, `{ fail: 'why' }`.

**Accepting, starting, following** (like a quest log): accepting (the offer's conversation, a reply, a proposal, the
`start` effect, `ctx.missions.accept`) does not start anything. Accepted missions wait, several at once, and one starts when
the player gets to the place of its first objective, within its `when`; only then do timers, items and `ride` begin (a first
objective with no place starts as soon as nothing else runs). One mission is **followed** (saved; chosen in the journal, J;
accepting follows it if nothing else is): it has the HUD objective, the marker and the route on map and minimap
(`ctx.nav.follow`). Accepted ones keep a marker; offers not yet accepted a small one on the maps only. All of them are in
the points of interest under «Missioni».

The journal groups known missions and their notes by `questline`: give each line a stable id in the mission definitions
and its displayed name in `QUESTLINES` in `lib/story/index.js`. Definitions without a questline are shown in «Altre missioni».
The current or followed mission's group is selected on opening. Found notes remain readable in their respective group
even if their mission cannot yet be listed as available.
The journal (J, `layers/missions.js`) lists missions by state (In corso, Accettate in attesa, Disponibili / Da accettare,
Completate, Fallite when a run was failed and can be retried), shows a detail pane with objectives/progress, timer, rewards
(read from mission effects) and prerequisites, and a mission sheet (the «i» button) with explanation, state, objectives and
the found documents re-read through `lib/note-reader.js`. An optional `description` (or `summary`) string on a mission
definition, if present, is used as the explanation; otherwise one is built from questline, giver, hours, prerequisites and
the start label. Save management (quick save, reset, export/import) stays in the Esc menu under `#menu-missions`.

**Words**: the story keeps no text in code. Each mission has a Markdown file in `lib/story/testi/`, lines `- key = text`
(everything else is notes), read by `lib/story-text.js`; a missing or empty one shows `[DA SCRIVERE: key]`. Dialogue is
written by the owner only: an agent adds empty lines with a note on what they must convey.

**Rules of the game**: one mission under way at a time (no offers or proposals meanwhile). Failing or giving up (menu) takes back the
pay, the choices and the weapons of that run, and the mission is offered again. The player is on foot to talk, pick up and
deliver. Boxes are carried in the arms, or seen on the rack of a two-wheeler. `custom` code that throws fails the mission.

**Money**: one finite wallet (`lib/wallet.js`, starts at 300 €, `localStorage['bologna-portafoglio']`), read and written
as `ctx.tobacco.state.money`: writing it saves it and updates the HUD. A seller checks before giving
(`ctx.food.can(price)`; `ctx.food.buy` refuses by itself and says so) and never hands over what was not paid. `pay`/`dock`
change the wallet and a ledger in the save (`ctx.missions.earned`). The wallet goes into the exported save and back.

**Story people**: a character with a face of their own is an entry of `CHARACTERS` in `lib/people-avatars.js` (never part
of the crowd, fetched when first asked for), placed with `ctx.people.spawn({ character: 'marco', … })` (null until
loaded) or `venue.person(x, z, a, { char: 'marco' })`. A contact may have `face` (a picture baked from that model by
`tools/bake-portraits.mjs`), `role`, and `known`, a condition: the Contatti app lists who is known or has written.

**Messages** (the phone's «Messaggi»; contacts write, they never call). A message is
`{ id, from, text: string | [strings], replies?: [{ text, set?, effects?, answer? }] }`; the `id` is needed to refer to it.
- Sent by a mission: the `message` effect, a `message` objective, or `start.message`.
- Between missions, `MESSAGES`: `{ …, when }` sends it once when the condition holds; with `every: seconds` it comes back
  (a repeatable invitation: accept is a reply with `{ start: id }`, decline one without), never during a mission nor while
  the last one is unanswered.
- **Proposals by the player**: `CONTACTS[id] = { name, color, proposals: [{ id, text, when?, start?: missionId,
  answer?, refuse?: { when, text }, set?, effects? }] }`. Shown in that conversation while no mission is under way and `when`
  holds (and the mission to start is available).

**From another layer**: `ctx.missions.register(def, contacts)`, `addContact(id, c)`, `addMessage(m)`, `start(id)`,
`accept(id)`, `places()`, `talk(nodes, end)`, `done(id)`, `owns(weaponId)`, `choice(key)`, `active`, `step`, `items`, `markers` (read by the maps),
`reset()`; `ctx.messages.send(m)`; bus `'mission'` `{ type: 'start'|'step'|'done'|'fail', id, step? }`. In a mission's own
code `api` has `ctx`, `vars` (saved with the run), `choices`, `items`, `test(c)`, `apply(effects)`, `done()`, `fail(why)`,
`save()`, `messages`.

**Save**: `localStorage['bologna-missioni']`, versioned (`lib/mission-save.js`: a new format takes a `MIGRATE` entry);
a broken one is set aside in `bologna-missioni-bak`. From the menu it can be reset, exported to a file and imported back.

**Weapons**: a weapon given by a mission declares `owned: ctx => ctx.missions?.owns('id')` in `ARMOURY`.

**Hands busy**: while a mission has something carried and the player is on foot, `ctx.handsBusy` is true: no punches,
kicks, weapons, picking up, food, smoking or phone, and what was in the hands is put away. Any new action done with the
hands asks `ctx.handsBusy` first.

**Who must be there**: a person of a mission with `immortal: true` takes no damage, is not knocked down, frightened or
carried off, and is put back if lost or pushed away (used for who waits for a delivery).

**Outcome**: an effect may carry `if` (`{ pay: 30, if: { not: late } }`), and dialogue nodes too. On completion the engine
plays a short chime and, if this run really paid, the sum rises up the screen (`lib/reward.js`). A mission with
`radio: true` turns music on at the first ride (the car's radio in a closed cab, else the phone's).

## Notes

Papers, photos and letters found in the world and read on screen. Rules in `lib/notes.js` (no DOM), the sheet they are read
on in `lib/note-reader.js`; `layers/missions.js` adds the E action («Leggi», «Guarda»: within 1.7 m, looking at it) and
lists them in the journal. A note is data, listed in `NOTES` of `lib/story/index.js` (or `ctx.missions.addNote(n)`):

```js
{ id: 'x-lettera', mission: 'x', title: '…', text: ['paragrafo', …],
  at: ctx => ctx.luogo?.note('lettera') ?? null,      // [x, z] of the thing itself; drawn by the place's layer
  verb: 'Guarda', picture: (g, w, h) => {},            // optional: a drawn picture above the words
  when: { notes: ['x-altra'], state: ['active', 'done'], if: condizione } }      // optional; all must hold
```

`mission` says under which mission of the journal it is listed, whatever that mission's state; nothing is said before the
first is found, then «Note n di m». What has been found is in the missions' save (`notes`): exported, imported, cleared with
it. The words are the author's, in the mission's Markdown file. Draw the thing where it can be seen and looked at; one not
yet available stays in sight without the E action (nothing appears out of nowhere).

## Hand-made places break by rule (`lib/breach-curated.js`, test/breach-curated.mjs)

- Everything a layer adds to the scene, and every near mesh of `ctx.placeItems`, is broken as drawn: a blow takes a ragged volume out of the triangles where it lands and closes it with thick dark masonry. The collision of the place is not changed, so what is seen stays what stops. Work is done only when something is struck; a mesh is indexed the first time a blow comes near.
- Adding a place needs nothing. Declare only: a real interior to be seen through the hole (`ctx.handMade`), a layer of people or vehicles (`EXEMPT`, with the reason), a layer that only dresses houses of the map (`DRESSING`: its drawing is cut, the house behind breaks as usual).
- A house of the map with something hand-made inside, or reached by a real interior (`curated.sealed(building)`) is never opened into generated rooms: rockets, cars and shockwaves go through `store.shut` (`layers/breach.js`), which cuts its drawing instead. Where `ctx.handMade` says the true inside is behind the wall, it opens as before.
- Only dwellings are lived in: buildings of kind `gate`, `wall`, `church`, `tower` and `roof` (`MASONRY`, `lib/breach-spaces.js`) never get generated rooms, floors or furniture, and are sealed like the above. The position of a blow reaches `store.shut` in `event.hit` (test/breach-inside.mjs).
- What is generated stays inside the outline: a floor plan is cut with `clipPolygon`, which parts courtyards and notches into separate pieces.
- Towers are left to `lib/towers.js`.
- At most 40 holes of hand-made places stand at once: for a new one the oldest out of sight is mended (with those carved from what it left); with all in sight nothing opens. Heaps at the foot of any opening come from `heapAt` (`lib/debris-pieces.js`), tagged so that they go when the hole is mended.
- A wall cut by holes loses what cannot stand: tongues narrower than .32 m and pieces holding to nothing (`lib/breach-crumble.js`, holes of kind `crumb`).
- Standing above the street one is stopped by the walls of that height (`perchedStep`, `lib/treads.js`).

## Not covered by the engine yet
Each of these needs its own work before a mission that uses it (most can be tried first as a `custom` objective):
- a companion who walks or rides with the player;
- police: reaction to crimes, chase, arrest, losing them;
- stealth: who sees and hears the player, alarm;
- new weapons (knife, bat) and keeping a weapon away until a mission gives it;
- threatening or hurting somebody as an objective of its own (today: a choice in a conversation, or `custom` with events);
- vehicles given, required by type (a van) or to be wrecked; machines and objects to sabotage;
- places still to be built and the people in them with a look of their own;
- more than one mission under way at a time;
- cut scenes, fades, camera moves other than the close-up of who speaks, or time passing on screen.

## Game modes (`lib/game-mode.js`)

The root of the site is the landing page (`index.html`); the game is `play/index.html` and `play/debug/index.html`, both with a `<base>` pointing at the root, so every path in the code stays relative to it. `MODE` is decided once, from the address:

| address | `MODE.name` | missions | tools | arsenal | endless | invincible | panel |
|---|---|---|---|---|---|---|---|
| `play/` | `storia` | yes | | | | | |
| `play/?modo=libero` | `libero` | | yes | yes | yes | yes | |
| `play/debug/` | `debug` | yes | yes | yes | yes | yes | yes |
| `play/?modo=prova` (this computer only: tests and tools) | `prova` | yes | yes | yes | | | |

- `missions`: the story layer is installed (missions, notes, contacts, messages, journal, saved progress in the menu); in free play the pizzeria has regular workers and no story notes or board.
- `tools`: «Vai a», jumping to points of interest and from the map, new vehicles (Z), repairing (R), hour and weather.
- A new feature reads `MODE`, never the address. Anything the player earns or does is saved under `saveKey(name)`: one set per mode, the story keeping the plain names. Settings are shared.
- The page's methods (`ctx.goTo`, `ctx.spawner.spawn`, `ctx.placePlayer` …) are not restricted: only what the player can reach is.


## Tutorial prompts

`ctx.tutorial?.show({ id, title, text })` presents a blocking tutorial with an OK button. The controls pause the city,
mission time and audio and clear held input; OK resumes them. Optional stable `id` means once per mode, saved only
when acknowledged. A second prompt waits for the current one. Use this for automatic gameplay explanations and
`notify.js` for ordinary messages and status notifications.

## Moving lights (`lib/near-lights.js`)

- Still lamps: `ctx.lights.add({...})`. Lights that move or flash (headlamps, brakes, blasts, fires): `h = ctx.near.light({ color, reach, power, kind: 'point' | 'beam', wide, first, day })` once, then every frame it should shine set `h.x/y/z/yaw` and call `ctx.near.show(h, strength)`. Without `show` it fades out. Never `PointLight` or `SpotLight`.
- They are painted from above into the lamp map of `lib/lights.js`, so surfaces do no more work. A beam gets a plan of the walls, posts, people and cars in front of it (shadows). How many: `LEVELS`, by the «Luci dinamiche» setting.
- Lights come from existing data (street lamps, vehicles, fires); new still lights of a street go through the skill `decora-via`.
- `STREET` in `layers/effects.js` is the strength of the street lamps at night; wet ground mirrors the same map (`lib/weather-surface.js`).
