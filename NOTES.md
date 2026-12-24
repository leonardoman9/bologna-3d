# Bologna in 3D: project notes

**Run:** double-click `start.command`, or `python3 tools/serve.py --open` (http://127.0.0.1:8017/, `PORT=` changes the port). Opening `index.html` directly does not work.

**Coordinates:** metres from Piazza Maggiore (44.4938, 11.3430). x = east, z = south, y = up, y = height above the local ground (real elevation is added during rendering). yaw 0 looks north (-z); forward = (-sin yaw, -cos yaw).

**Data** (`data/`, OpenStreetMap, ODbL; the credit on the page must stay). Whole municipality.
- `t/{i}_{j}.json`: 1 km files, each `{ "i,j": {b, s, a, t} }` for 500 m tiles. `b` buildings `{r seed, k, h, st style, p rings, w wall codes}`; `w`: 0 open, 1 portico, 2 shared wall; `gf` ground-floor plan (see lib/portico.js), `mer` battlements. `s` streets `{k, n?, w?, s?, cov?, link?, p}`, `a` squares, `t` trees flat x,z list.
- `far.json` simplified city, `roads.json` far roads, `land.json` ground cover, `landmarks.json`, `city.json` bounds, old-town ring, file list.
- Rebuild: POST `tools/queries/q1..q5.txt` to Overpass, save as r1..r5.json, run `tools/build-city.mjs`. Then `tools/build-lamps.mjs r6.json data` for `lamps.json` (q6.txt). Then `node --max-old-space-size=8000 tools/build-props.mjs <OSM folder> data` for `data/props/`; run it after every city rebuild.
- Living city: `data/transit.json` contains routes and stops, `data/graph/` the road network and signals, and `data/crowd.json` pedestrian density. Rebuild with `node --max-old-space-size=6000 tools/build-transit.mjs <OSM folder> data`, `node --max-old-space-size=6000 tools/build-roadgraph.mjs <OSM folder> data`, and `node --max-old-space-size=4000 tools/build-crowd.mjs <OSM folder> data`. The transit builder uses r7.json (q7.txt) as well as r2 and r6. Rebuild the road graph and transit data whenever the city tiles change.

**Code:** `main.js` loads `layers/*` in order; `layers/stream.js` builds detail tiles near `ctx.focus` in small time slices and shows the far version elsewhere. `CONTRACT.md` lists the shared interfaces. Ground layers are painted at y = 0 in renderOrder without depth writes; terrain adds a shared depth surface and drapes the geometry over the hills. No build step; Three.js 0.188 in `vendor/`.

**Owner's preferences:** never use pointer lock in Firefox-based browsers (it froze the mouse system-wide in Zen); Esc must always free the mouse; Caps Lock runs, Shift jumps; F swaps Walk/Fly; in Fly a click shows "Walk here".

**Known limits:** about 3,100 real building heights, the rest estimated. Colours and windows invented. City walls: only the surviving pieces and gates.

After every city rebuild also run `node --max-old-space-size=6000 tools/build-transit.mjs <OSM folder> data` and `node --max-old-space-size=6000 tools/build-roadgraph.mjs <OSM folder> data`.

## Terrain
- `data/terrain.bin` (gzip) and `data/terrain.json`: ground heights in metres, Piazza Maggiore = 0. Fine grid 25 m over the municipality, coarse grid 200 m for the horizon.
- Source: Regione Emilia-Romagna, DTM 5x5 (LiDAR), CC BY 4.0. The credit is shown on the page and must stay.
- Rebuild: `node tools/build-terrain.mjs <raw dir> <out dir>`.
- `lib/terrain.js` patches Three.js' shader chunks, so every layer keeps working in flat coordinates (y = height above the local ground) and is lifted while drawing. `ctx.geo.height(x, z)` gives the same height on the CPU. The camera and the sun are lifted only during the render call.
- Buildings carry `aAnchor` (their centre): `terrain.settle(group)` gives each one a common floor plane (up to 3 cm/m of slope, 12 with a portico) and extends the walls down to the ground. Pieces added to a tile later go through `terrain.adopt()` by themselves.
- Flat shapes on the ground (renderOrder < 0) must be cut along the grid with `drape()`, otherwise they sink into slopes.
- A material that must stay where it is (sky, stars) sets `material.userData.noTerrain = true`.

## Cinema Modernissimo (underground)
- `layers/modernissimo.js` works in local metres (u towards the screen, w south) around the canopy in Piazza Re Enzo. Below ground it drives the walker itself through `ctx.driver` on its own stacked floors (`AREAS`, `BLOCKS`), so `geo.floor` and the rest of the city are untouched.
- From the street the stair is seen through a stencil hole (ref 3, render orders 810–812). The depth reset forgets the city only where the rooms must win (down into the opening from above, everywhere but up through it from below), so every room must stay a closed shell. The canopy is painted into the weather's roof map: no rain or snow falls down the stair.
- Lighting is baked into vertex colours (`lib/modernissimo-kit.js`): no real lights, same look by day and night.
- Modelled from published photos and the Cineteca's floor plan; room sizes are estimates, and foyer, bar and stairs are rearranged along a straight route.

## Facade breaches
- `layers/breach.js` (events, collision walls, debris, dust), `lib/breach-wall.js` (the deformable panel), `lib/breach-room.js` (room and furniture). Listens to `'crash'` with a `wall`; the first blow of 4000 kg m/s or more cuts that stretch (up to 7.2 m x 7 m) out of the merged facade meshes (index triangles made degenerate, the rest of each triangle redrawn) and redraws it as a half-brick lattice carrying the same attributes, so the facade shader paints it as before. The first blow is spread over three frames: swap, room, strike; a redraw over two: panel, then thickness/cracks/heap.
- Damage accumulates for the whole session: dents and an outward ring, plates displaced between radiating cracks, plaster off with a real edge, single wythes and bricks out (painted glass first). Cells that lose their support fall; over an opening wider than 2 m an arch of masonry comes down up to the floor slab (upper floors never collapse). The slab, broken joists, a piece of the room upstairs, twisted windows and shutters, and the rubble heaps are all in the panel's `core` mesh. A run of open columns >= 82 cm from shin to head height splits the collision walls and registers the room in `geo.holes` (so `geo.inBuilding` answers no there). The heaps (at most 50 cm high) are solid as a mound: `geo.floor` and `geo.vfloor` include them, wheels are dragged and jolted, loose things rest on a convex hull.
- A tile or portico cell that is rebuilt is cut again (each new facade mesh once); the panel is hidden when its tile is not detailed.
- Only `house`/`plain` buildings that are not named, palaces, landmarks, porticoes of the Scuderie, walls with graffiti, rooms of other layers or listed places (`KEEP`, station). At most 24 breaches (no recycling) and 170 rubble bodies.

## Palazzo Re Enzo
- `lib/places-enzo.js` draws it and owns its collisions and floor heights: the same points make the walls and what stops you (`enzoSolid` switches off the generic outlines and replaces `b.gf` at run time, so a city rebuild needs no patch).
- Courtyard 0.75 m above the square (steps outside the gate and into the west arm); the stair is walkable to its top landing; the upper loggia and the halls are not.
- Also covers the four arms of the Voltone del Podestà (the Podestà's south passage is widened there) and the Torre dei Lambertini.
- Heights are estimated from photographs; plan positions of stair, well, chapel and gate are placed by eye on the OSM footprint; inscriptions are our own wording.

## Torre degli Asinelli
- `lib/asinelli-plan.js` is the single source for plan and walking (floors, flights, barriers, headroom), in the tower's own frame; `lib/asinelli-model.js` builds the meshes from the same numbers, then leans and turns them; `layers/asinelli.js` drives the walker (`ctx.driver`), from the arches of the rocchetta's south front to the summit at 89 m.
- While `ctx.viewHigh` (height above 12 m in the tower) detail, shadows, haze and the listed places reach further.
- Published: 97.2 m, lean about 1.3° west, 498 steps, spiral then 42 flights, floors at 35, 54.5, 69, 83 m (Bologna Welcome emergency plan). Room sizes, openings and summit details are estimated from photographs. The real tower is closed to visitors since autumn 2023.
- Walls are rubble-filled masonry: about 1.7 m at the foot of the shaft above the rocchetta and 1 m at the top (published: about 3 m at the foundations, 1 m at the summit; `WS` = inner half-width per section). The outer profile is the published one. Openings, floor ledges and doors show that depth.
- What is thrown or falls inside and around the tower collides with the drawn meshes (`lib/tri-shell.js`, used by `lib/indoor.js`, `lib/physics.js`, `lib/ragdoll.js`, `layers/carry.js`), not with the map outline of the two buildings or the walker's floor.
- On the summit a wooden take-off on the north-west side (`RAMP` in the plan, a game addition: it does not exist) lets the player jump: flight and landing are a driver in `layers/asinelli.js`; `ctx.falling` feeds the wind in `layers/audio.js`.

## Breakable trees and portico supports
- Collision circles carry `post.tree` / `post.col` (`lib/geo.js`); driven, loose and bus collisions ask `ctx.breakables.hit()` (`lib/breakable.js`) before bouncing.
- `layers/felling.js`: thresholds are momentum against trunk radius. A broken tree is zeroed in the three instanced versions (`ctx.trees.hide`) and redrawn from its parts.
- `layers/colonne.js`: `lib/portico.js` records in `B.parts` the vertex runs of every bay and support of a detailed cell; breaking collapses them in place, so intact porticoes are unchanged. `ctx.onFine` re-applies it when a cell is rebuilt. Only the arch and vault of one bay fall.
