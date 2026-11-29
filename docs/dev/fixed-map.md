# The fixed map

Every expedition goes into one hand-built map, the Under-Parish, instead of a generated one ([#142](https://github.com/JoshuaBelden/undercroft/issues/142), part of the pivot: [handoff-pivot.md](../handoff-pivot.md#maps-a-place-not-a-maze-decided)). Players learn it run by run. Its rooms are built one at a time in Blender ([room-viewer.md](room-viewer.md#building-a-room)), shipped through the asset build, and laid out from data. The procedural generator is retired; it survives only for the tests that need content no room has yet (see [Tests](#tests)).

For now the map is the way in (#150: the Sewer, the crack, the Storeroom and the First Stair, one room) the first tunnel on from the door at the foot of the stair, at its end the Parish Walk, off the Walk's east side the Charnel House and off its west the Priests' Crypt, and past its far doorway the Vestry (grey boxes: [The rooms](#the-rooms)), laid out in the map's assembly file ([The assembly](#the-assembly)).

The map is built room by room, each joined to the rest by a plain hall for now, to walk and check it. While it is, expeditions start in the room being worked on (`UNDER_PARISH.start`, the newest), and every room since the way in has spawn markers and a way out (`extract-0`: stand by it and hold interact), so a room is checked without walking the whole map to it. Set `start` back to `'sewer'` when the map is done; tests already start there (`SessionOptions.start`, `server/testing/harness.ts`). Which ways are blocked, which shortcuts open and what is wired to what comes after, once the whole static map is approved.

## Files

| File                                    | What                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/lib/content/map/under-parish.ts`   | `UNDER_PARISH` (`MapDef`): its name, its rooms (from its assembly), the doors that stay shut           |
| `scripts/blender/map/first_step.py`     | The assembly, `art/blender/maps/first_step.blend`: rooms linked in, tunnels drawn; writes the manifest |
| `scripts/blender/map/tunnels.py`        | A tunnel, swept along its curve, built as a room of its own                                            |
| `src/lib/shared/map/maps.generated.ts`  | `ASSEMBLIES`: each assembly's rooms, where each stands and its depth (from `art/export/maps/*.json`)   |
| `scripts/build-rooms.ts`                | `pnpm asset:rooms` (and `asset:build`): `art/export/rooms` -> `static/assets/shared/rooms` + `ROOMS`   |
| `src/lib/shared/map/rooms.generated.ts` | `ROOMS`: each room's markers, colliders, volumes, sounds, model and lightmap URLs. The server reads it |
| `src/lib/shared/map/room.ts`            | `readRoom` / `roomPiece`: a room's nodes into markers and a `PieceDef` (shared with the room viewer)   |
| `src/lib/shared/map/fixed.ts`           | `MAP_PIECES`, `fixedLayout` (the map laid out), `sealedDoors`                                          |
| `src/lib/shared/map/crates.ts`          | `roomCrates`: a lootable at every marker                                                               |
| `src/lib/shared/map/nav.ts`             | The nav grid: over a room's bounds (`sampleBounds`)                                                    |
| `server/session.ts`                     | Lays the map out and fills it (`populateFixed`)                                                        |
| `src/lib/game/map/MapRenderer.ts`       | Draws each room with its lightmap (`src/lib/game/rooms/roomModel.ts`)                                  |

## Shipping a room

`pnpm asset:rooms` builds every `art/export/rooms/<room>.glb`:

1. Its nodes are read with the room viewer's `readRoom`. Any warning fails the build: an unknown marker, a key nothing holds, a sound not in `sounds.ts`.
2. Its markers, colliders and volumes go into `ROOMS` (as a `RoomDef`: a `PieceDef` with its lightmap and its sounds), and out of the model.
3. The model is deduplicated, welded, its textures turned to WebP at 1024 px, and meshopt-compressed with both UV maps, to `static/assets/shared/rooms/<room>.<hash>.gltf` (its textures in `textures/` beside it).
4. Its lightmap (`<room>.lightmap.png`) becomes a near-lossless WebP, and its light probes (`<room>.probes.bin`) a hashed copy.

The output is cleared first and the names are content-hashed, so an unchanged room keeps its files. `pnpm asset:build` runs it too. Commit `rooms.generated.ts` and the built files.

## The map as data

`UNDER_PARISH` takes its rooms from its assembly (`ASSEMBLIES.first_step`): each room by name (a key of `ROOMS`), its `position`, its quarter-turn `rotation` and its `depth` (0 above, the Sewer; then the Parish, the Ossuary, the Quarries). `sealed` lists doors that stay shut, as `<room>/<door marker>`: seams to rooms not built yet. None, now the stair's door opens on the first tunnel.

## The assembly

The whole map is laid out in one Blender file, `art/blender/maps/first_step.blend` (the handoff's [Blender](../handoff-pivot.md#blender)). It is never exported; what the game reads is its manifest.

- **Rooms** are linked in from their own `.blend` (File > Link, collection `<room>`), each as an instance named `room-<room>`. Move it, and turn it in quarter turns about Z, to where it stands; its custom property `depth` is its depth. Edit a room in its own file, never here: the link shows the change when the assembly is opened again.
- **Tunnels** are drawn here, as poly curves in the `tunnels` collection, `tunnel-<n>`, each point the middle of its floor ([Tunnels](#tunnels)).
- **The manifest**, `art/export/maps/first_step.json`: each room instance's place, in game axes (Blender's x, z, -y; a turn about Z is the same turn about +Y). `pnpm asset:rooms` turns it into `ASSEMBLIES` (`maps.generated.ts`), and fails if it names a room that isn't built.

```
blender -b --factory-startup -P scripts/blender/map/first_step.py   # make the assembly (once): the Sewer, tunnel-0
blender -b art/blender/maps/first_step.blend -P scripts/blender/map/first_step.py -- --tunnels   # tunnels again, and the manifest
blender -b art/blender/maps/first_step.blend -P scripts/blender/map/first_step.py -- --manifest  # the manifest only
blender -b art/blender/maps/first_step.blend -P scripts/blender/map/first_step.py -- --add <room> <x> <y> <z> [turns] [depth]  # link a room in
pnpm asset:rooms
```

After moving a room, `--manifest`; after drawing or changing a tunnel, `--tunnels`. Then `pnpm asset:rooms`.

The manifest lists rooms by name; `fixedLayout` puts the map's start room (`MapDef.start`) first, since a layout's first placement is where the expedition starts.

## Tunnels

A tunnel is built from its curve as a room of its own (`tunnels.py`), in the map's place (its origin is the map's, so it stands at 0, 0, 0): `art/blender/rooms/tunnel-<n>.blend`, rebuilt every time (the curve is its source; don't edit the `.blend`), and `art/export/rooms/tunnel-<n>.glb`, linked back into the assembly. It ships like any room.

- **Its cross-section**: dressed stone walls (`mat-tunnel-wall`) to the springing line, a shallow brick barrel vault (`mat-tunnel-vault`), a rough rock floor (`mat-tunnel-floor`). The curve's custom properties set its `width` (2.6 m), `spring` (the walls, 2.6 m) and `rise` (the vault over them, 0.9 m). The floor follows the curve's height, so a tunnel can slope.
- **Its ends**: a wall with a doorway, `start_door_width` / `start_door_height` (or `end_...`): the size of the doorway of the room it joins, so the two line up; with none, a dead end. Start a tunnel on the far side of a room's doorway (its door marker's position, back through the wall's depth).
- **Its collision**: a floor slab per stretch along its slope, each wall from mitre to mitre (a wall run on past a bend would stick out across the passage), a post on the outside of each bend, the vault, and the wall round each doorway, only as deep as the room's own doorway behind it.
- **No light**: a tunnel has no lamps, so nothing is baked (no lightmap, no probes): the headlamp lights it. Room meshes are marked (`userData.room`, `MapRenderer`), so `ProbeLight` never takes one for something that moves.

The first, `tunnel-0`, runs 52 m from the double door at the foot of the First Stair: south, a bend, and down 1.2 m to a dead end, where the Parish will join.

`fixedLayout` turns it into a `MapLayout`, the same shape the generator made, so collision, doors, ropes and crates read it as they did: one placement per room (its `tier` is its depth), a crate at every lootable marker (`roomCrates`: nothing is rolled away or turned into another kind, as the generator's `placeCrates` did), and a door at every door marker (`placeDoors`).

## The rooms

| Room            | Script                                 | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sewer`         | `scripts/blender/map/sewer.py`         | The way in: the Sewer, the crack, the Storeroom, the First Stair                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `tunnel-0`      | the assembly (`tunnels.py`)            | 52 m from the First Stair's door to the Parish Walk                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `parish-walk`   | `scripts/blender/map/parish_walk.py`   | Grey box. A grand lit hall, 10 m wide and 10 m to the vault's crown, its ceiling level while the floor steps down: a 22 m upper hall, wall-to-wall stairs (1.4 m) to a 14 m landing with a hall off each side (`socket-side-0`, `-1`), stairs again (2.2 m), a 22 m lower hall to a doorway on (`socket-door-1`), to the Vestry. Cage lamps down both walls, baked. Each side hall ends in a 2.4 × 3 m doorway (`SIDE_DOOR`): the east one opens on the hall to the Charnel House, the west on the Priests' Crypt's |
| `tunnel-1`      | the assembly (`tunnels.py`)            | 10 m from the Walk's east side hall to the Charnel House                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `charnel-house` | `scripts/blender/map/charnel_house.py` | Grey box. 22 × 32 m under an 11.5 m vault. Twelve slab tables in rows, floor drains between; the Bone Chute (a grate over a 6 m shaft, solid for now); the church stair up the east wall to a landing 5 m up and the bricked-up arch it once went on through (a discovered extraction, later). Partly lit: cage lamps hang over the tables                                                                                                                                                                          |
| `tunnel-2`      | the assembly (`tunnels.py`)            | 10 m from the Walk's west side hall to the Priests' Crypt                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `priests-crypt` | `scripts/blender/map/priests_crypt.py` | Grey box. 18 × 32 m under a 10 m vault: a nave between two rows of pillars, three rows of burial niches down both walls, and at the west end a dais up three steps with Father Lenoir's marble altar tomb, its lid shoved aside, and the robbed grave dug out in front of it (1.4 m deep). Dim: votive candles at the altar and in two niches                                                                                                                                                                       |
| `tunnel-3`      | the assembly (`tunnels.py`)            | 10 m from the Walk's far doorway (3 × 4 m) to the Vestry                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `vestry`        | `scripts/blender/map/vestry.py`        | Grey box. 16 × 24 m under a beamed timber ceiling 7.5 m up, dark panelling to 2.6 m and stone above. A wooden gallery 3.6 m up along the east wall (robes on hooks under it), its stair up the south wall; a run of tall vestry cabinets down the west wall; the font of holy water; the long vesting table. Lit by candles: sconces, a rack by the font, a candelabrum                                                                                                                                             |

### The catalogue's rooms

The rest of the handoff's room catalogue (23 rooms) is built from short descriptions in `scripts/blender/map/catalogue.py`, by the grey-box builder `scripts/blender/map/greybox.py`: a `Room` is its size (`w` across x, `d` along y, the walls' height `h`), a barrel vault (`rise`, along `axis`) or a flat ceiling, its `Door`s (a wall, where along it, the floor height of the doorway, joined by a hall or dark past it), and parts: blocks (furniture, machinery, sarcophagi; solid or not), pillars, platforms (rims, ledges, landings, daises), stairs (solid, or hanging), pits and basins (with water), niches, ropes and lamps. A room with lamps is baked; a dark one isn't (the headlamp lights it). Every one gets spawns and `extract-0` by its first doorway.

```
blender -b --factory-startup -P scripts/blender/map/catalogue.py -- build <room|all> [--force]
blender -b art/blender/maps/first_step.blend -P scripts/blender/map/catalogue.py -- plan     # where each goes, nothing written
blender -b art/blender/maps/first_step.blend -P scripts/blender/map/catalogue.py -- layout   # into the assembly, halls and all
pnpm asset:rooms
```

**The layout** (`CONNECTIONS`): each line joins a doorway already placed (one of the first five rooms' `ANCHORS`, or a room an earlier line placed) to a new room's, across a straight hall 8 m long, or longer in 4 m steps until neither the hall nor the room overlaps anything (`TAKEN`: the first five rooms, roughly). Rooms aren't turned, so a doorway faces the one it joins. These halls (`tunnel-4` on) are stand-ins to walk and review every room; the real passages, which ways are blocked and the shortcuts come once the map is approved.

**Depth** comes from the rooms built to go down, 16 m each (`DEPTH`): the Bone Well's rim is on depth 1 and its floor on depth 2, its stair down the walls; the Sinkhole, the Broken Stair and the Stone Shaft each go from a doorway on depth 2 to one on depth 3, down a rope (the stair breaks off 6 m over its landing). The Sunken Ossuary has no doorway: it is under a hole in the Sorting Vault's floor, a rope down a 3 m shaft into it.

| Depth  | Rooms (from what)                                                                                                                                                                                                                  |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Smugglers' Cellar (the Vestry's south doorway), Explorers' Camp, the Bone Well's rim; the Pump Room (the Charnel House's north doorway), the Survey Station (its south)                                                            |
| 2      | Ossuary Hall (the Bone Well's floor), Burial Gallery, Rat Warren (a crawl round a solid core), Webbed Gallery; Sorting Vault, Sunken Ossuary (rope); Plague Pit, Family Mausoleum                                                  |
| 2 to 3 | The Sinkhole (the Webbed Gallery), the Broken Stair (the Family Mausoleum), the Stone Shaft (the Sorting Vault)                                                                                                                    |
| 3      | Quarry Gallery (the Sinkhole), Quarrymen's Lodge, the Cistern (swum), the Drowned Chapel; the Hoist Shaft (the deep extraction: `extract-1` in its cage); the Saints' Crypt (the Broken Stair); the Lower Chapel (the Stone Shaft) |

Doorways no hall joins yet are dark past them: the Smugglers' Cellar's tunnel to the street and the Pump Room's storm drain (extractions, later).

**Reviewing**: the admin screen's teleports (F10, Player) list every room of the fixed map (`roomPoints`: each one's first spawn), and the map starts in one of them (`UNDER_PARISH.start`).

A room's flat floors run a little way over the head of a flight of stairs below them (0.35 m), so no gap opens between the floor and the flight's ramp: a nav column falling in one cuts the grid across the whole width.

## What a room's markers do

The marker names are the kit's ([asset-pipeline.md](asset-pipeline.md#conventions-1)), with a few things a fixed room adds ([room-viewer.md](room-viewer.md#ladders-locks-keys-and-sounds)):

- **Spawns** face the way their marker faces (`PieceDef.spawnYaws`).
- **Lootables** with `holds` always hold that item (`CratePlacement.holds`): the crate is never jammed or locked, and the item is put back whenever the crates are filled again, unless it is still in there.
- **Doors** carry their marker's name and their kind, `type` (see [Doors](#doors)). With no type, a door is the double door, fitted to its doorway by `width` and `height` (`DoorPlacement.size`).
- **Locked doors** (`key`): `doorSeconds` (`src/lib/shared/items/lootables.ts`) opens them only for someone carrying that item, in `GATES.keySeconds`; opening one uses the item up. The client's prompt says what it needs.
- **Sealed doors** (the map's `sealed`) are barred (`Doors.bar`): they rattle and won't open, "(it won't open)". None are sealed now.
- **Ladders** are ropes (`rope-<n>` with `ladder = 1`, and `exit` for a way out): climbed as a rope is, drawn by the room's model, so `HangingRopes` leaves them out.
- **Sounds** are listed in `RoomDef.sounds`, for sound along the tunnels (Phase 3) to play.

## Doors

Each kind of door is data, `DOOR_TYPES` in `src/lib/content/doors.ts`: its model, its size (the collision box while shut, and the doorway it fits) and whether it has a bar to lift before it opens. A door marker names its kind with `type = "<id>"`; one with none is the double door.

| Type               | What                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `double`           | Two painted, iron-strapped leaves and a bar across them (the generator's stairs, the chapel)         |
| `simple-wood-door` | A plank door in a timber frame (1.2 × 2.2 m), hung on its left, an iron thumb latch: the Storeroom's |

The models are built by `scripts/blender/map/doors.py` into `art/blender/props/doors.blend` and exported as props (`art/export/props/<door>.glb`, then `pnpm asset:build`). The conventions are the double door's: the origin on the floor in the middle of the doorway, the room side +Y (the door marker's +Y points into the room), each leaf its own object (`door-leaf-l` hinged at -X, `door-leaf-r` at +X) swinging away from the room side, a bar as `door-bar`. The frame is part of the model, so the room's doorway is cut to the frame's outside.

**A new kind of door:** build it in `doors.py` (a function in `DOORS`), export, `pnpm asset:build`, add it to `DOOR_TYPES`, and name it on a door marker. The room build warns about a type there is no such door of.

## The server

`Session` lays out `fixedLayout(seed)` (a test can ask for the generator, below). `populateFixed` fills it: its crates (`Crates`, with what each holds), its seams barred. Nothing is scattered: what is in the map is what its rooms put there. There are no creatures yet (Phase 4: `creatures.quiet`), and no Affliction is laid on the map (Phase 7: the Affliction is calmed, so nothing is summoned). `regenerate` (admin) lays the same map out again with a new seed: new loot.

## Light probes

A room's lightmap lights its own surfaces. Anything that moves (an explorer, a crate, a door's leaves, a dropped thing, creatures to come) isn't in it, and would be black away from the headlamp. Light probes light them: a grid through the room, each the light reaching that point from every way.

- **Baked** with the lightmap (`scripts/blender/map/probes.py`, called from the room's script after `bake_lightmap`): a probe every 1.5 m across and 1 m up (`PROBE_SPACING`), those inside the rock left out (from inside the room, every way out meets a face from its front). The bake's lamps are added straight: each one's radiance (its power over its area and pi) over the solid angle it fills, as much of it as the probe can see (five points across it, so a grate or a shaft's walls shade it in part): an opening is a few hundredths of the sky, too little for rays to find. Then 96 rays gather what the surfaces give back: the lightmap where each lands, times the surface's average colour. The probes in the rock are filled from their neighbours, so blending near a wall doesn't pull in black. About 40 seconds for the way in. Saved as `<room>.probes.bin`.
- **Stored** as order-1 spherical harmonics of radiance (four coefficients of red, green and blue: the first four of Three.js's light probe), little-endian float32 after a short header (`src/lib/shared/map/probes.ts`, `readProbes`).
- **Sampled** (`sampleProbes`) where a thing stands: the eight probes round it, blended by nearness; and turned into the light falling on each side of it (`irradiance`, Three.js's own sum).
- **In the game**, `ProbeLight` (`src/lib/game/rooms/probeLight.ts`) looks through the scene every half a second and teaches each lit material that isn't a room's (one with no lightmap) to take the probes: a few lines added to its shader put their irradiance in with its other light. Before each is drawn, it samples the probes at its position. Light only, no shadows; the headlamp still lights everything as a real light. Rooms placed by the map are moved, not turned, for now.
- **Tuning**: `PROBES.gain` (`src/lib/content/map/probes.ts`): the lightmap clips at 1 where the daylight is strongest, the probes don't, so they are turned down to sit alongside it.

## The nav grid

A fixed room has no cells on the generator's grid, so `buildNav` samples its bounds (`PieceDef.bounds`, from its colliders) on the same 0.5 m lattice, every floor in each column from the top down: the walkway, the channel, the Storeroom, the foot of the stair 4 m below. Points not connected to the spawn are dropped. A passage the grid has to thread must leave a body's radius (0.28 m) either side of a lattice line: the Sewer's squeeze is 0.8 m wide with its middle no more than 0.1 m off a line (`fixed.test.ts` checks the grid reaches the stair's foot, and on through its door to the far end of the first tunnel).

## The client

`MapRenderer` loads each room's model as it is and lights it with its lightmap (`roomModel.ts`: on the second UV, at pi, as in the room viewer), static. The preloader (`preloadRun`) fetches each room's model and lightmap behind the descent bar, and the hub's prefetch warms them. Everything that reads a server layout looks its pieces up in `MAP_PIECES`.

The diagnostics benchmark still walks a generated map, drawn with the generator's pieces (`MapRenderer` falls back to `PIECES`), until it walks the fixed map.

## Tests

Tests run on the fixed map (the real built `ROOMS`): `src/lib/shared/map/fixed.test.ts` (the layout, the key, the doors, the ladder, the nav grid) and `server/fixed.test.ts`, which plays the way in end to end: the key from its crate, the door opened with it and the key used up, the stair's door opened onto the tunnel, out by the ladder. `Diver.climbOut()` (`server/testing/harness.ts`) climbs the map's way out.

Tests of what no room has yet (creatures, the Gloaming and his rite, kinds of lootable, webs, rubble walls, the gate, the stash, survey, room tasks) run on a map from the retired generator: `useSessions({ generated: true })` for a file, or `{ generated: true }` as `newSession`'s options for one test. They move to the fixed map as rooms with that content are built, or go with their feature.

## Adding a room

1. Build it ([room-viewer.md](room-viewer.md#building-a-room)) and export it to `art/export/rooms/<room>.glb`, with its lightmap.
2. `pnpm asset:rooms`.
3. Link it into the assembly where it stands ([The assembly](#the-assembly)), join it to the rest with a tunnel if it needs one, write the manifest (`-- --tunnels` or `-- --manifest`) and `pnpm asset:rooms` again. Unseal the door it joins, if one is in `sealed`.
