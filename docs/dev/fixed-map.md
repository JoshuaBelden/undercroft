# The fixed map

Every expedition goes into one hand-built map, the Under-Parish ([#142](https://github.com/JoshuaBelden/undercroft/issues/142), part of the pivot: [handoff-pivot.md](../handoff-pivot.md#maps-a-place-not-a-maze-decided)). Players learn it run by run. Its rooms are built one at a time in Blender ([room-viewer.md](room-viewer.md#building-a-room)), shipped through the asset build, and laid out from data. The procedural generator that came before it is gone.

The map is the way in (#150: the Sewer, the crack, the Storeroom and the First Stair, one room), the first tunnel on from the door at the foot of the stair to the Parish Walk, the four rooms round the Walk, and the rest of the handoff's room catalogue (grey boxes: [The rooms](#the-rooms), [The catalogue](#the-catalogue)), joined by real passages on three depths ([The layout](#the-layout)), all in the map's assembly file ([The assembly](#the-assembly)). Expeditions start in the Sewer (`UNDER_PARISH.start`).

The static map comes first: nothing blocks a way yet (no rubble, no locked doors but the Storeroom's), so its flow can be walked and checked. Which ways are blocked, which shortcuts open and what is wired to what comes after, once the whole static map is approved.

## Files

| File                                    | What                                                                                                   |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/lib/content/map/under-parish.ts`   | `UNDER_PARISH` (`MapDef`): its name, its rooms (from its assembly), the doors that stay shut           |
| `scripts/blender/map/first_step.py`     | The assembly, `art/blender/maps/first_step.blend`: rooms linked in, tunnels drawn; writes the manifest |
| `scripts/blender/map/tunnels.py`        | A tunnel, swept along its curve, built as a room of its own                                            |
| `scripts/blender/map/layout.py`         | The layout: where every room stands, its depth, every passage (drawn and built as tunnels)             |
| `scripts/blender/map/catalogue.py`      | The catalogue's rooms and the junctions, as grey boxes (`greybox.py`)                                  |
| `src/lib/shared/map/maps.generated.ts`  | `ASSEMBLIES`: each assembly's rooms, where each stands and its depth (from `art/export/maps/*.json`)   |
| `scripts/build-rooms.ts`                | `pnpm asset:rooms` (and `asset:build`): `art/export/rooms` -> `static/assets/shared/rooms` + `ROOMS`   |
| `src/lib/shared/map/rooms.generated.ts` | `ROOMS`: each room's markers, colliders, volumes, sounds, model and lightmap URLs. The server reads it |
| `src/lib/shared/map/room.ts`            | `readRoom` / `roomPiece`: a room's nodes into markers and a `PieceDef` (shared with the room viewer)   |
| `src/lib/shared/map/fixed.ts`           | `MAP_PIECES`, `fixedLayout` (the map laid out), `sealedDoors`                                          |
| `src/lib/shared/map/doors.ts`           | `tierLookup`: the depth a place is on, the room's it is in                                             |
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

`UNDER_PARISH` takes its rooms from its assembly (`ASSEMBLIES.first_step`): each room by name (a key of `ROOMS`), its `position`, its quarter-turn `rotation` and its `depth` (1, 2 or 3: [Depths](#depths)). `sealed` lists doors that stay shut, as `<room>/<door marker>`: seams to rooms not built yet. None.

## The assembly

The whole map is laid out in one Blender file, `art/blender/maps/first_step.blend` (the handoff's [Blender](../handoff-pivot.md#blender)). It is never exported; what the game reads is its manifest.

- **Rooms** are linked in from their own `.blend` (File > Link, collection `<room>`), each as an instance named `room-<room>`. Move it, and turn it in quarter turns about Z, to where it stands; its custom property `depth` is its depth. Edit a room in its own file, never here: the link shows the change when the assembly is opened again.
- **Tunnels** are drawn here, as poly curves in the `tunnels` collection, `tunnel-<name>`, each point the middle of its floor ([Tunnels](#tunnels)). `layout.py` draws them from its passages.
- **The manifest**, `art/export/maps/first_step.json`: each room instance's place, in game axes (Blender's x, z, -y; a turn about Z is the same turn about +Y), and its depth. `pnpm asset:rooms` turns it into `ASSEMBLIES` (`maps.generated.ts`), and fails if it names a room that isn't built, or one on no depth (1 to 3).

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

A tunnel is built from its curve as a room of its own (`tunnels.py`), in the map's place (its origin is the map's, so it stands at 0, 0, 0): `art/blender/rooms/tunnel-<name>.blend`, rebuilt every time (the curve is its source; don't edit the `.blend`), and `art/export/rooms/tunnel-<name>.glb`, linked back into the assembly. It ships like any room. Its curve's `depth` is its depth.

- **Its cross-section**: dressed stone walls (`mat-tunnel-wall`) to the springing line, a shallow brick barrel vault (`mat-tunnel-vault`), a rough rock floor (`mat-tunnel-floor`). The curve's custom properties set its `width` (2.6 m), `spring` (the walls, 2.6 m) and `rise` (the vault over them, 0.9 m). The floor follows the curve's height, so a tunnel can slope.
- **Its ends**: a wall with a doorway, `start_door_width` / `start_door_height` (or `end_...`): the size of the doorway of the room it joins, so the two line up; with none, a dead end. Start a tunnel on the far side of a room's doorway (its door marker's position, back through the wall's depth).
- **Its collision**: a floor slab per stretch along its slope, each wall from mitre to mitre (a wall run on past a bend would stick out across the passage), a post on the outside of each bend, the vault, and the wall round each doorway, only as deep as the room's own doorway behind it.
- **Water**: with `water` (a height, map space), water stands in it wherever its floor dips under that: a dark sheet over each stretch, and a `vol-water-<n>` volume under it, waded or swum as any water.
- **No light**: a tunnel has no lamps, so nothing is baked (no lightmap, no probes): the headlamp lights it. Room meshes are marked (`userData.room`, `MapRenderer`), so `ProbeLight` never takes one for something that moves.

The first, `tunnel-0`, runs 52 m from the double door at the foot of the First Stair: south, a bend, and down 1.2 m to a dead end, where the Parish will join.

`fixedLayout` turns it into a `MapLayout`, which collision, doors, ropes and crates read: one placement per room (its `tier` is its depth), a crate at every lootable marker (`roomCrates`: nothing is rolled away or turned into another kind), and a door at every door marker (`placeDoors`).

## The rooms

| Room            | Script                                 | What                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| --------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sewer`         | `scripts/blender/map/sewer.py`         | The way in: the Sewer, the crack, the Storeroom, the First Stair                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `tunnel-0`      | the assembly (`tunnels.py`)            | 52 m from the First Stair's door to the Parish Walk                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `parish-walk`   | `scripts/blender/map/parish_walk.py`   | Grey box. A grand lit hall, 10 m wide and 10 m to the vault's crown, its ceiling level while the floor steps down: a 22 m upper hall, wall-to-wall stairs (1.4 m) to a 14 m landing with a hall off each side (`socket-side-0`, `-1`), stairs again (2.2 m), a 22 m lower hall to a doorway on (`socket-door-1`), to the Vestry. Cage lamps down both walls, baked. Each side hall ends in a 2.4 × 3 m doorway (`SIDE_DOOR`): the east one opens on the hall to the Charnel House, the west on the Priests' Crypt's |
| `tunnel-1`      | the assembly (`tunnels.py`)            | 10 m from the Walk's east side hall to the Charnel House                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `charnel-house` | `scripts/blender/map/charnel_house.py` | Grey box. 22 × 32 m under an 11.5 m vault. Twelve slab tables in rows, floor drains between; the Bone Chute, an open 6 m shaft into the Sorting Vault's ceiling, about 11 m down to the bone heap, for your own rope (depth 1 to 2); the church stair up the east wall to a landing 5 m up and the bricked-up arch it once went on through, depth 1's way out (`extract-0`). Doorways north (Pump Lane) and south (the Bearers' passage). Partly lit: cage lamps hang over the tables                               |
| `tunnel-2`      | the assembly (`tunnels.py`)            | 10 m from the Walk's west side hall to the Priests' Crypt                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `priests-crypt` | `scripts/blender/map/priests_crypt.py` | Grey box. 18 × 32 m under a 10 m vault: a nave between two rows of pillars, three rows of burial niches down both walls, and at the west end a dais up three steps with Father Lenoir's marble altar tomb, its lid shoved aside, and the robbed grave dug out in front of it (1.4 m deep). Two doorways through the south wall, clear of the niches (`SOUTH_DOORS`): the processional way and the crack behind the crypt. Dim: votive candles at the altar and in two niches                                        |
| `tunnel-3`      | the assembly (`tunnels.py`)            | 10 m from the Walk's far doorway (3 × 4 m) to the Vestry                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `vestry`        | `scripts/blender/map/vestry.py`        | Grey box. 16 × 24 m under a beamed timber ceiling 7.5 m up, dark panelling to 2.6 m and stone above. A wooden gallery 3.6 m up along the east wall (robes on hooks under it), its stair up the south wall; a run of tall vestry cabinets down the west wall; the font of holy water; the long vesting table. Doorways west (the processional way), east (the Bearers' passage) and south (Lamplighters' Cross). Lit by candles: sconces, a rack by the font, a candelabrum                                          |

### The catalogue

The rest of the handoff's room catalogue is built from short descriptions in `scripts/blender/map/catalogue.py`, by the grey-box builder `scripts/blender/map/greybox.py`: a `Room` is its size (`w` across x, `d` along y, the walls' height `h`), a barrel vault (`rise`, along `axis`) or a flat ceiling, its `Door`s (a wall, where along it, the floor height of the doorway, its size, joined by a passage or dark past it), and parts: blocks (furniture, machinery, sarcophagi; solid or not), pillars, platforms (rims, ledges, landings, daises), stairs (solid, or hanging), pits and basins (with water, solid sides under their edges to mantle out against), niches and lamps. A room with lamps is baked; a dark one isn't (the headlamp lights it). Each gets spawns by its first doorway (for the admin teleport; a way down lists its foot's doorway first, so they aren't over the drop), four along the wall either side of the doorway's line, each inside the walls and clear of holes and solid furniture, and a way out (`extract-0`) only where the map has one (`Room.extract`). Each doorway is the size of the passage that joins it: `DOOR` (a hall, 2.4 × 3 m), `ROAD` (4 × 4 m), `SQUEEZE` (1.2 × 2 m: the nav lattice threads it), `CRAWL` (1.2 × 1 m: too low to crouch). Stairs, platforms, landings and pillars are `stone` (cut stone, textured by depth); `accent` stays a flat colour (furniture, tarps, maps). A room whose ceiling is the floor of the room above (`ceiling_solid=False`) has walls that stop at it, so they don't stand up through that floor as a lip.

The catalogue also holds the **junctions**: small dark rooms (6 m square, no spawns) where passages meet, a T or a crossing, a doorway in the middle of each wall that has one (`door-0` north, `door-1` east, `door-2` south, `door-3` west).

```
blender -b --factory-startup -P scripts/blender/map/catalogue.py -- build <room|all> [--force]
```

The Bone Well is three rooms stacked over one shaft, a room a depth: the rim (`bone-well-rim`, depth 1), a floor round the top of the shaft; the gallery (`bone-well-gallery`, depth 2) and the floor (`bone-well-floor`, depth 3), each 16 m tall, its ceiling the floor of the room above (`ceiling_solid=False`). A lap of the stair down each of the two lower rooms: four hanging flights round the inside of the shaft, a landing at each corner. The Explorers' crack (`explorers-crack`, depth 2) is a 5 m shaft from the camp's floor down to a squeeze at its foot: a drop. The Sunken Ossuary has no doorway: it is under a hole in the Sorting Vault's floor, a 4 m shaft into it. **No ropes hang in the map** but the Sewer's ladder: explorers bring their own, tied to the edge with a piton ([world.md](world.md#pitons)).

### Materials

Rooms and passages are textured by depth, so the map reads by depth at a glance: `common.DEPTH_SETS` (`scripts/blender/map/common.py`) gives each depth a texture set (from `art/textures/`, see [asset-pipeline.md](asset-pipeline.md#raw-art)) for each use (`wall`, `vault`, `floor`, `stone`, `wood`, `metal`, `marble`):

| Depth           | Walls and vault                | Floor                          |                                   |
| --------------- | ------------------------------ | ------------------------------ | --------------------------------- |
| 1, the Parish   | `Bricks073C`, brick            | `PavingStones127`, stone flags | the newest part, brick and mortar |
| 2, the Ossuary  | `Road015C`, dark dressed stone | `Tiles093`, cobbles            |                                   |
| 3, the Quarries | `Rock061`, raw rock            | `Ground051`, packed earth      | cut, not built                    |

- **A grey-box room** takes its depth's sets (`catalogue.py` builds each with its depth from `layout.DEPTHS`). A room overrides a use with `Room(sets=...)`: `RAW_ROCK` (rock over packed earth) for the Explorers' Camp, its crack and the Rat Warren; `PLASTER` for the Survey Station; `LIMESTONE` (`Tiles139`) for the Bone Well and the Saints' Crypt; `WET_ROCK` (`Rock037`, mossy) for the Cistern and the Drowned Chapel; `CORRODED` (`Metal056C`) for the Pump Room's and the Hoist Shaft's iron; `None` keeps a use's flat colour (the Plague Pit's lime-wash, over earth). Any use with no set (`accent`, `bone`, `water`...) stays the room's flat colour.
- **A passage** is made of its depth's walls, vault and floor (`mat-tunnel-<depth>-<use>`, `tunnels.py`).
- **The hand-built rooms** (`parish_walk.py`, `priests_crypt.py`, `vestry.py`, `charnel_house.py`, `sewer.py`) name their own sets: the Walk's whitewashed brick (`Bricks050`), the Priests' Crypt's limestone (`Tiles139`) and dug grave (`Ground051`), the Charnel House's broken white tiles (`Tiles133D`), the Vestry's panelling (`Wood028`).

UVs are projected in world space, one repeat per `tile` metres, so a set's scale is the same on every face. A change of material is a rebuild of the room (`--force`) and a new bake: `kit.get_material` keeps a material already in a .blend.

## The layout

`scripts/blender/map/layout.py` lays the whole map out: where each of the catalogue's rooms stands (`PLACES`: its floor's middle, and its depth) and every passage between them (`PASSAGES`), from the layout sketch the map was approved from. Three zones on depth 1, each pair joined twice (a major way and a minor), with T junctions and crossings; three more linear zones on depth 2; no zones on depth 3, one or two ways into each room.

```
blender -b --factory-startup -P scripts/blender/map/layout.py -- plan                     # check it, nothing written
blender -b art/blender/maps/first_step.blend -P scripts/blender/map/layout.py -- layout   # into the assembly, built
pnpm asset:rooms
```

A **passage** runs from a doorway (`<room>/<door>`: a catalogue room's, or one of the first five rooms' `ANCHORS`) to a doorway, or to a dead end, by its corners. It leaves each doorway square, and its floor slopes evenly from one doorway's height to the other's (a corner with a third value dips that far under it). Its kind (`KINDS`) is its cross-section and the doorway that fits it:

| Kind      | What                                                              |
| --------- | ----------------------------------------------------------------- |
| `hall`    | A plain passage, 3.2 m wide, 3 m to the vault's springing         |
| `road`    | A quarry road or processional way, 5 m wide, 4 m to the springing |
| `squeeze` | A crack, 1.4 m wide                                               |
| `crawl`   | A low culvert or burrow, 1.6 m wide and 1.15 m high: crawled      |
| `flooded` | A hall with water standing in it, `flood` m over its lowest floor |
| `ledge`   | A gallery or rock shelf (a hall, for now)                         |

A passage can change kind at a corner (a kind's name among its corners): it is built as two tunnels, `tunnel-<name>-0` and `-1`, the doorway between them the smaller kind's. `plan` checks every passage meets its doorways square, keeps to one depth (or comes from the depth above to the top of a way down), slopes no steeper than 1 in 4, and that nothing overlaps anything (rooms, each tunnel's stretches, the first five rooms' `TAKEN`).

### Depths

The map has exactly three depths, and every room and passage is on one (its `depth` in the assembly): the Parish (1, the way in too), the Ossuary (2), the Quarries and the water (3). The depth a player is on is the room's they are in, never their height: a stair or a slope in a room stays on its depth, and rooms of one depth stand higher or lower than each other. A placement's `tier` is its depth less one. `tierLookup` (`src/lib/shared/map/doors.ts`) finds it by the rooms' bounds (a room before a passage; where two meet, the one whose floor is higher, as a room stacked on another is, then the smaller); the server's deepest level reached and the client's level banners read it.

Depths change only in the rooms built to go down, each on the depth at its foot: the Bone Well's stair (1 to 2 to 3), the Bone Chute and the Explorers' crack (1 to 2), the Sinkhole, the Broken Stair and the Stone Shaft (2 to 3; the stair breaks off 6 m over its landing). All but the stair are drops, for your own rope and a piton.

| Depth | Zones and rooms                                                                                                                                                                                                                                                           |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | The Parish proper (the way in, the Walk, the Charnel House, the Priests' Crypt, the Vestry); the Works (the Pump Room, the Smugglers' Cellar, off Pump Lane's crossing); the Edge (the Survey Station, the Explorers' Camp, the Bone Well's rim, off Lamplighters' Cross) |
| 2     | The Arranged Dead (the Bone Well's gallery, Ossuary Hall, the Burial Gallery, the Family Mausoleum); the Tipped Dead (the Sorting Vault, the Plague Pit, the Sunken Ossuary); the Abandoned (the Rat Warren, the Webbed Gallery, the Explorers' crack)                    |
| 3     | The Quarry Gallery, the Quarrymen's Lodge, the Hoist Shaft, the Lower Chapel, the Stone Shaft; the Cistern and the Drowned Chapel; the Saints' Crypt, the Broken Stair, the Sinkhole; the Bone Well's floor                                                               |

**Ways out**: the Sewer's ladder, the Charnel House's church stair and the Smugglers' Cellar's tunnel to the street on depth 1; the Family Mausoleum's stair up into the churchyard on depth 2; none on depth 3 (resolving the Affliction may open one there for the run, later). Doorways no passage joins are dark past them: the smugglers' tunnel and the mausoleum's stair.

**Reviewing**: the admin screen's teleports (F10, Player) list every room of the fixed map with spawns (`roomPoints`: each one's first spawn), grouped under the depth each stands on (`byDepth`, by `tierLookup`: Depth 1, 2, 3, then the server-only ones under Other), by name within a depth.

A room's flat floors run a little way over the head of a flight of stairs below them (0.35 m), so no gap opens between the floor and the flight's ramp: a nav column falling in one cuts the grid across the whole width.

## What a room's markers do

The marker names are the kit's ([asset-pipeline.md](asset-pipeline.md#conventions-1)), with a few things a fixed room adds ([room-viewer.md](room-viewer.md#ladders-locks-keys-and-sounds)):

- **Spawns** face the way their marker faces (`PieceDef.spawnYaws`).
- **Lootables** with `holds` always hold that item (`CratePlacement.holds`): the crate is never jammed or locked, and the item is put back whenever the crates are filled again, unless it is still in there.
- **Doors** carry their marker's name and their kind, `type` (see [Doors](#doors)). With no type, a door is the double door, fitted to its doorway by `width` and `height` (`DoorPlacement.size`).
- **Locked doors** (`key`): `doorSeconds` (`src/lib/shared/items/lootables.ts`) opens them only for someone carrying that item, in `GATES.keySeconds`; opening one uses the item up. The client's prompt says what it needs.
- **Sealed doors** (the map's `sealed`) are barred (`Doors.bar`): they rattle and won't open, "(it won't open)". None are sealed now.
- **Quest doors, ropes and ways out** (`quest = "<flag>"` on a door, rope or extract marker): there, or open, only for a party with that quest flag ([quests.md](quests.md#what-quests-open)).
- **Walls** (`wall-<kind>-<n>`, with `width` and `height`): rubble, a false wall or a web standing in an opening ([world.md](world.md#walls)).
- **Rite sites** (`rite-<n>`): where the rite can be performed ([rite.md](rite.md#rite-sites)).

The quests' markers (the Family Mausoleum's door, the reliquary rockfall, the Bone Chute's rope, the Hoist Shaft's way out, the rite sites) are added to the rooms' .blend files by `scripts/blender/map/quest_markers.py` and exported; run it again after changing it.

- **Ladders** are ropes (`rope-<n>` with `ladder = 1`, and `exit` for a way out): climbed as a rope is, drawn by the room's model, so `HangingRopes` leaves them out.
- **Sounds** are listed in `RoomDef.sounds`, for sound along the tunnels (Phase 3) to play.

## Doors

Each kind of door is data, `DOOR_TYPES` in `src/lib/content/doors.ts`: its model, its size (the collision box while shut, and the doorway it fits) and whether it has a bar to lift before it opens. A door marker names its kind with `type = "<id>"`; one with none is the double door.

| Type               | What                                                                                                 |
| ------------------ | ---------------------------------------------------------------------------------------------------- |
| `double`           | Two painted, iron-strapped leaves and a bar across them                                              |
| `simple-wood-door` | A plank door in a timber frame (1.2 × 2.2 m), hung on its left, an iron thumb latch: the Storeroom's |

The models are built by `scripts/blender/map/doors.py` into `art/blender/props/doors.blend` and exported as props (`art/export/props/<door>.glb`, then `pnpm asset:build`). The conventions are the double door's: the origin on the floor in the middle of the doorway, the room side +Y (the door marker's +Y points into the room), each leaf its own object (`door-leaf-l` hinged at -X, `door-leaf-r` at +X) swinging away from the room side, a bar as `door-bar`. The frame is part of the model, so the room's doorway is cut to the frame's outside.

**A new kind of door:** build it in `doors.py` (a function in `DOORS`), export, `pnpm asset:build`, add it to `DOOR_TYPES`, and name it on a door marker. The room build warns about a type there is no such door of.

## The server

`Session` lays out `fixedLayout(seed)` (a test can put content into it first, below). `populateFixed` fills it: its crates (`Crates`, with what each holds), its seams barred. Nothing is scattered: what is in the map is what its rooms put there. The creatures are those that live in the map's lairs (`MapDef.lairs`, stronger the deeper: [creatures.md](creatures.md#lairs)); no moths come to lamps (`creatures.quiet`), and no Affliction is laid on the map (Phase 7: the Affliction is calmed, so nothing is summoned). `regenerate` (admin) lays the same map out again with a new seed: new loot.

## Light probes

A room's lightmap lights its own surfaces. Anything that moves (an explorer, a crate, a door's leaves, a dropped thing, creatures to come) isn't in it, and would be black away from the headlamp. Light probes light them: a grid through the room, each the light reaching that point from every way.

- **Baked** with the lightmap (`scripts/blender/map/probes.py`, called from the room's script after `bake_lightmap`): a probe every 1.5 m across and 1 m up (`PROBE_SPACING`), those inside the rock left out (from inside the room, every way out meets a face from its front). The bake's lamps are added straight: each one's radiance (its power over its area and pi) over the solid angle it fills, as much of it as the probe can see (five points across it, so a grate or a shaft's walls shade it in part): an opening is a few hundredths of the sky, too little for rays to find. Then 96 rays gather what the surfaces give back: the lightmap where each lands, times the surface's average colour. The probes in the rock are filled from their neighbours, so blending near a wall doesn't pull in black. About 40 seconds for the way in. Saved as `<room>.probes.bin`.
- **Stored** as order-1 spherical harmonics of radiance (four coefficients of red, green and blue: the first four of Three.js's light probe), little-endian float32 after a short header (`src/lib/shared/map/probes.ts`, `readProbes`).
- **Sampled** (`sampleProbes`) where a thing stands: the eight probes round it, blended by nearness; and turned into the light falling on each side of it (`irradiance`, Three.js's own sum).
- **In the game**, `ProbeLight` (`src/lib/game/rooms/probeLight.ts`) looks through the scene every half a second and teaches each lit material that isn't a room's (one with no lightmap) to take the probes: a few lines added to its shader put their irradiance in with its other light. Before each is drawn, it samples the probes at its position. Light only, no shadows; the headlamp still lights everything as a real light. Rooms placed by the map are moved, not turned, for now.
- **Tuning**: `PROBES.gain` (`src/lib/content/map/probes.ts`): the lightmap clips at 1 where the daylight is strongest, the probes don't, so they are turned down to sit alongside it.

## The nav grid

`buildNav` samples each room's bounds (`PieceDef.bounds`, from its colliders) on the same 0.5 m lattice, every floor in each column from the top down: the walkway, the channel, the Storeroom, the foot of the stair 4 m below. Points not connected to the spawn are dropped. A passage the grid has to thread must leave a body's radius (0.28 m) either side of a lattice line: the Sewer's squeeze is 0.8 m wide with its middle no more than 0.1 m off a line (`fixed.test.ts` checks the grid reaches the stair's foot, and on through its door to the far end of the first tunnel).

## The client

`MapRenderer` loads each room's model as it is and lights it with its lightmap (`roomModel.ts`: on the second UV, at pi, as in the room viewer), static. The preloader (`preloadRun`) fetches each room's model and lightmap behind the descent bar, and the hub's prefetch warms them. Everything that reads a server layout looks its pieces up in `MAP_PIECES`.

**Only what is near is drawn.** `placementNeighbours` joins the placements whose bounds touch (within 1 m): a room and the passages at its doorways, a passage and what is at its ends, the Bone Well's rooms stacked on each other. `MapRenderer.showAround` draws the placement you are in and those within `DRAW_HOPS` (3) joins of it, so the passage out of a room, the junction or room at its end and the next passage on (about 19 of the Under-Parish's 92 on average, 35 at most); the play page calls it from its room check, four times a second. The map view and the free camera draw everything.

The diagnostics benchmark walks the fixed map too (`benchmarkRoute`: from where the catacombs begin through each room with a spawn).

## Tests

Tests run on the fixed map (the real built `ROOMS`): `src/lib/shared/map/fixed.test.ts` (the layout, the key, the doors, the ladder, the nav grid; every passage joined to both its ends with no lip a player can't step up, no rope hung but the ladder, and a way out of every pool) and `server/fixed.test.ts`, which plays the way in end to end: the key from its crate, the door opened with it and the key used up, the stair's door opened onto the tunnel, out by the ladder. `Diver.climbOut()` (`server/testing/harness.ts`) climbs the map's way out.

Every test runs on the fixed map. What no room has yet (walls, a gate, the barred stair) a test stands in the map itself, with `SessionOptions.edit` and the fixtures in `src/lib/shared/testing/maps.ts`; Absalom, calmed on the map until #148, is woken with `SessionOptions.awake` ([testing.md](testing.md#fixed-map-fixtures)).

## Adding a room

1. Build it ([room-viewer.md](room-viewer.md#building-a-room)) and export it to `art/export/rooms/<room>.glb`, with its lightmap.
2. `pnpm asset:rooms`.
3. Give it a place and its depth in `layout.py`'s `PLACES`, and passages to it in `PASSAGES`; `-- layout` ([The layout](#the-layout)) and `pnpm asset:rooms` again. Unseal the door it joins, if one is in `sealed`.
