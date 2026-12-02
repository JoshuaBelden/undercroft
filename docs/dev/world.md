# World mechanics

The things in the catacombs that ask more of you than a hold of interact: what bites back from the lootables you reach into, fragile and cursed treasure, rubble and webs across side passages, the mausoleum's locked gate, fonts, the smugglers' hidden stashes and climbing pitons. All of it is server-authoritative and data-driven: each is a field on an item, a lootable or the map's data, never an item id in the logic. The design is in [the handoff](../handoff-gear-crafting-loot.md).

## Files

| What                                                      | Where                                                                                                                                        |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Catches, `together`, `breaks`, `hidden`, `fill`, `meter`  | `LootableDef` and `OpenWay` in `src/lib/content/lootables.ts`                                                                                |
| `protects`, `fragile`, `cursed`, `breaks`, `place.anchor` | `ItemDef` in `src/lib/content/items.ts`                                                                                                      |
| A room's searching cost                                   | `MapDef.searchSanity` in `src/lib/content/map/under-parish.ts` (the Plague Pit's)                                                            |
| Reaching in, smashing, noticing, filling                  | `server/systems/crates.ts` (`reachIn`, `shatter`, `notice`, `fillAt`)                                                                        |
| Hidden and filled-from lootables' state                   | `server/crates.ts` (`Crate.unseen`, `Crate.fills`, the snapshot's `noticed`, `dry`)                                                          |
| Creatures coming out of a lootable                        | `Creatures.spawnAt` in `server/creatures.ts`                                                                                                 |
| The meter fed                                             | `AfflictionDirector.raise` in `server/affliction.ts`                                                                                         |
| Fragile things in a hard fall                             | `Session.falls` in `server/session.ts`                                                                                                       |
| Cursed things' drain                                      | `SanitySystem.drain` in `server/systems/sanity.ts`; whispers in `src/lib/game/play/hazards.ts`                                               |
| Walls: false, rubble and webs                             | `FALSE_WALLS`, `RUBBLE_WALLS`, `WEBS` in `src/lib/content/map/walls.ts`; `server/systems/walls.ts`; `src/lib/game/play/walls.ts`             |
| Gates                                                     | `GATES` in `src/lib/content/doors.ts`; `gateSeconds` in `src/lib/shared/items/lootables.ts`; `server/systems/doors.ts`                       |
| Pitons                                                    | `PITONS` in `src/lib/content/rope.ts`; `pitonAnchor`, `applyPitons` in `src/lib/shared/items/rope.ts`; `RopeSystem.hammer`                   |
| Tests                                                     | `server/systems/world.test.ts`, `server/systems/walls.test.ts`, `server/systems/fonts.test.ts`; fixtures in `src/lib/shared/testing/maps.ts` |

## Catches

A lootable's `catches` are what can go wrong reaching into it. They run every time someone opens it (`CrateSystem.reachIn`), and some only the first time:

- `bite` (a rat nest): `damage` off the opener's sanity, unless something they wear `protects` against `unless` (`bites`). A `bitten` event.
- `condition` (a cocoon): the condition (`poisoned`) for `seconds`, unless something worn protects against `unless` (`poison`).
- `spawn` (a bone pile's rat swarm, a sarcophagus's spiders, a cocoon's): the first time only, with `chance`, `count` creatures of the kind come out on the nav points nearest it and go for the opener.

What is worn is `workingGear`: gear in the three gear slots, not broken. Gloves have `protects: ['bites', 'poison']`.

Also when it opens:

- `meter` (the reliquary alcove): the first time, the Affliction's meter goes up that much (`raise`; nothing once it is resolved).
- The map's `searchSanity` for the room it stands in (the Plague Pit, 4): every time, off the opener's sanity. A `CratePlacement` records its `piece` for this.

**Two at once.** An `OpenWay` with `together: 2` (the sarcophagus lid without a crowbar) is only usable with that many players holding interact at it: `canUse(way, inv, lootable, helpers)` counts the others (`CrateSystem.helpers`: holding interact, hands free, looking at the same lootable). The client can't see who is helping, so its prompt is red ("needs someone to help") until the server's `opening` count starts, then it fills.

## Fragile and cursed loot

- `fragile` (a jar): a hard landing (`FALL.hardSpeed` or faster) breaks every fragile stack carried, gone, with a `shatter` event (`item.break`). An `OpenWay` with `breaks` (smashing a trunk or an offering box open) breaks each fragile thing inside with that chance.
- `cursed: { sanity, phantom }` (the porcelain doll): while it is carried anywhere, that much sanity a second, on top of darkness and sights. The carrier alone hears its `phantom` sound (the doll's `doll.phantom`; a plain `whisper` for a cursed item without one) close by now and then (`CURSE_WHISPER` in the client's hazards feature: the first after 6 s, then every 14 to 30 s).

## Walls

A wall stands in an opening (`layout.walls`, a `WallPlacement`), its collision box carrying its id like a door's, so taking it away is `openDoor`. A room places one with a `wall-<kind>-<n>` marker (`rubble`, `false` or `web`; `width`, `height` and `depth`, m), facing the way it is met from (`PieceDef.walls`; laid out by `fixedLayout` as `<room>:<marker>`, a box of its size, `WallPlacement.size` and `yaw`). Down, it stays down for the host (`Kept.walls`, [persistence.md](persistence.md)). Its `kind` says what it is:

- **A false wall** (no kind) looks like the rock round it. A crowbar in the hand at it (`prySpots`, `FALSE_WALLS.reach` and `angle`) pries for `FALSE_WALLS.prySeconds`, heard `pryNoise` away every `pryEvery` seconds, and it comes down (`fallNoise`).
- **Rubble** and **webs** are what they look like: the client draws a heap of rock the size of the opening (a placeholder until `rubble-wall.glb`) or a web, and they are never pried. A room's false wall is drawn as a slab of its size.

The map's one wall so far: rubble choking the Saints' Crypt's reliquary crack ([quests.md](quests.md#what-quests-open)). The tests stand more in the Parish Walk (`standTestWalls`: a slab of stone, `TEST_WALL`, for the wall's piece).

- **Rubble:** something whose `breaks` includes `rubble` (the pickaxe), in the hand and working, at the rubble prompts "Break through". Holding interact counts `prying` to `RUBBLE_WALLS.seconds`, heard `noise` away, again every `every` seconds (`dig` event, `rubble.break`); then it comes down (`wallDown`). A quarryman's charge set down within its `radius` brings it down too (`WallSystem.blast`, from `HazardSystem`; the `blast` event names the wall).
- **Webs:** every swing that reaches one (the `swing` SimEvent, within the weapon's range and arc, bare hands' too: [combat.md](combat.md#bare-hands)) tears at it; `WEBS.hits` blows bring it down, or one from a weapon whose `cuts` includes `web` (the hatchet). A fire (`HazardSystem`) burns away every web within its radius and `WEBS.burn` more. `webHit` events carry `down` and `burned` (`web.tear`, `web.burn`).
- **How a web looks** (`#113`): `spider-web.glb`, built by `build_spider_web` in `scripts/blender/props.py`: two bowed sheets of strands, the back one smaller and mirrored, so it reads from an angle. Its texture is `art/textures/spider_web/spider_web_rgba_2k.png` (pale silk, the strands in the alpha; made from that folder's opacity map), kept at 2048 px (`PROP_TEXTURE_SIZE`, not the props' 512: the strands are a pixel or two wide). Each web gets a copy of the material that tears holes in it (`tearable` in `src/lib/game/play/walls.ts`: a patchy noise under `uTorn` is cut away), `WEBS.torn` more for each blow short of the last, and a blow shakes it (`WEBS.shake`). Looking at one prompts what gets through: swing a weapon, throw something that burns, or (with neither) what would.

Down is down for good, in the same `walls` list each tick carries. The nav grid is built with walls standing: nothing behind one is on it.

## Gates

A `gate-<n>` marker in a room is a door with a lock: it is placed with the room's doors, `kind: 'gate'`, with `GATES.size` for its box. No room has one yet (the tests stand one in the Parish Walk: `standTestGate`). It is shut and solid like any door, and opened like one, but it takes:

- a key carried anywhere (`unlocks`): `GATES.keySeconds`, and the key is used up;
- or lockpicks (`picks`) in the hand: `GATES.picksSeconds`, silently, with `GATES.snap` chance of losing a pick.

With neither, holding interact does nothing; the prompt is red ("needs a key or lockpicks"). `gateSeconds` is the shared rule. `Crates` hides one key for every gate, as for every locked trunk (the session passes it the count). The gate swings open toward the antechamber (`yaw` 0: leaves to +Z), heard `GATES.noise` away, with its own iron swing (`gate.mausoleum`, in place of a door's `door.unbar` and `door.open`: the client's doors feature checks the placement's `kind`). The client draws a placeholder iron gate until `mausoleum-gate.glb`.

## Fonts

A lootable with `fill` (the font) is filled from, not opened: no slots, no `open` ways. Holding interact at it with a `fill.needs` (a glass bottle) carried counts `opening` to `fill.seconds`, then turns one into a `fill.makes` (holy water) (a `filled` event, `lootable.font`). Each holds `fill.fills` (2 to 4, rolled per map in its own stream) before it runs dry; dry ones are in the tick's `crates.dry`. `openable` keeps fonts out of maps until both items exist. Fonts stand where a room has a `lootable-font-*` marker (the Vestry's). Discovering holy water by filling one comes with crafting.

## Smugglers' stashes

A lootable with `hidden: { reach, seconds }` (the stash) can't be opened, or looked at for opening, until someone notices it: looks at it from within `reach` m (within 0.3 rad, in sight) for `seconds`. `Crate.unseen` is true until then; `Crates.lookedAt` passes unseen ones over, and so does the client's targeting, using the tick's `crates.noticed`. Noticing is a `noticed` event; the noticer hears `stash.notice`. Its placeholder has a pale chalk cross over it (the planned decal).

## Pitons

An item with `place.anchor` (climbing pitons) is set down like a snare (hold attack, standing still). The `place` SimEvent goes to the rope system: `pitonAnchor(world, feet, facing)` looks for an edge in front, within `EDGE_SEARCH` (1.4 m): the tie point is the last floor before it falls away, so the rope hangs clear of the ledge however far back the piton was hammered from. Past it the floor has to fall away at once (on a solid block, the floor under the block would otherwise read as a drop), at least `PITONS.minDrop`, and no anchor within `PITONS.apart`. Each piton in is drawn where it went in, point down, with its item's model (`Ropes.drawPitons`). If there is one, it is an `Anchor` (`piton-<n>`) like a map's: added to the world, sent in the `ropes` message (`pitons`, applied with `applyPitons` before the tied ropes), heard `PITONS.noise` away (`piton` event, `piton.hammer`). Ropes are tied and untied there exactly as at a map anchor ([rope.md](rope.md)). With no edge, the piton goes back in the pack (`pitonFailed`).

## Admin

- **Bring down false walls** (`openWalls`) brings down rubble walls and webs too; **Open the doors** (`openDoors`) opens gates.
- **Unlock crates** (`unlockCrates`) also finds every stash and fills every font (`Crates.free`).
- Teleport to `lootable-<kind>` (`lootable-stash`, `lootable-font`...) to stand at one.

## Adding one

- **A catch:** a `LootCatch` on the lootable. A new kind of catch is a case in `reachIn`.
- **Protection:** a word in an item's `protects` and the same word in a catch's `unless`.
- **A room's cost:** the room in the map's `searchSanity`.
- **A wall kind:** a `WallPlacement.kind`, its tuning in `walls.ts`, its way down in `WallSystem` and its look in the client's `placeholder`.
- **A gate:** a `gate-<n>` empty in the piece (Blender), facing so the leaves swing into the side players come from.
