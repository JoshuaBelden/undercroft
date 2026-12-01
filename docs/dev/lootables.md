# Lootables

Everything in the map that is searched for loot: crates, the dead, locked trunks, and wall niches, bone piles, sarcophagi, tool chests, lockers, sunken satchels, offering boxes, vestry cabinets, rat nests, webbed cocoons, smugglers' stashes, the Surveyor's caches and reliquary alcoves. They are all one thing, `layout.crates` entries told apart by `kind`, so going through any of them works the same way (the loot screen, revealing, moving things: [items.md](items.md#loot-crates)). What differs is data. The design is in [the gear, crafting and loot handoff](../handoff-gear-crafting-loot.md#lootables).

## Files

| File                                 | What                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------- |
| `src/lib/content/lootables.ts`       | `LOOTABLES` (every kind, as data), `PENDING_ITEMS`, `LOOT_BUDGET`                        |
| `src/lib/content/loot.ts`            | `CRATES` (fill, reveal), `CORPSES` (fit), `TRUNKS` (the key), `LOOSE_LOOT`, `DROP_BOXES` |
| `src/lib/shared/items/lootables.ts`  | The rules: how one opens (`waysFor`, `bestWay`, `canUse`, `hasTool`), its middle         |
| `src/lib/shared/items/loot.ts`       | `rollLootable`, `trimToBudget`, `rollLoose`                                              |
| `src/lib/shared/map/crates.ts`       | `roomCrates`: a lootable at every marker; `fitsWhereItIs`                                |
| `server/crates.ts`                   | `Crates`: what each holds, sealed or not, keys, the budget, who has it open              |
| `server/systems/crates.ts`           | `CrateSystem`: opening one (the way, its time and noise), going through it               |
| `src/lib/game/items/Crates.ts`       | Their models (or placeholder boxes), lids, highlight                                     |
| `src/lib/game/play/crates.svelte.ts` | The prompt (the same rule as the server), sounds, the loot screen's title and flavor     |

## A lootable (`LootableDef`)

- `name` (the loot screen's title) and `flavor` (lines, one shown under the title, picked by the lootable's id with `flavorOf` so everyone sees the same).
- `model` (a `modelUrl`) or `null`: then it is drawn as a box of its `size` and `color`. Its planned model is listed on the admin Art & Assets page ([admin.md](admin.md#art-and-assets)).
- `size`: across (along the wall), high, deep (out from the wall), in metres. `solid`: in the collision world (crates, chests, lockers) or stepped over (bodies, bone piles, nests). `lookHeight`: where its middle is looked at, if not half its height.
- `slots` on the loot screen.
- `open`: its ways of opening (below). `sealed`: some are sealed, and open only other ways.
- `noise`: how far (m) its first opening is heard; `lootNoise`: each thing taken out of it or put in. `sound`: played as it is first opened (a `lootable.*` sound; for now every one plays the shared `loot.open` recording, until each has its own).
- `loot`, `rarity` and `prize`: what it holds (below). `lid`: a part of its model that swings up when it is opened (the crate's).
- `catches` (bites, poison, creatures coming out), `meter` (the alcove's), `hidden` (the stash, until noticed) and `fill` (the font): see [world.md](world.md).

## Opening

A way (`OpenWay`) is `seconds` of holding interact, the `verb` the prompt shows, and optionally:

- `tool`: something **in the hand**, not broken: `pry` (an item with `pry`, the crowbar), `cut` (an item whose `cuts` names this lootable: the knife cuts cocoons), `picks` (lockpicks) or `smash` (a sledgehammer). `hasTool` reads the item's fields, never its id.
- `key`: a key carried anywhere (`unlocks`), used up, at once (a press).
- `noise` and `every`: the work is heard that far, as it starts and every `every` seconds (prying, smashing), with the player as the source.
- `together`: it takes that many players at it at once (a sarcophagus lid pushed by two). `breaks`: opened this way, each fragile thing inside breaks with that chance (smashing). See [world.md](world.md#catches).

`bestWay(ways, inventory, lootable)` is the fastest way the player can use, a key first; null if none. The server opens it that way (`CrateSystem.work`), and the client's prompt is worked out by the same function, so they agree. With no way at all, a press only rattles it (`crateStuck`), and the prompt is red and says what it needs ("(needs a crowbar)").

**Sealed.** `sealed.chance` of them are sealed (rolled per lootable in the server's own stream). A sealed one opens only `sealed.open`. `hidden` seals (a jammed crate) look like the rest until someone tries one: the usual hold finds it stuck (`Crate.lock = 'jammed'`, `jamFound`). Others (a locked trunk, a sealed niche) are known from the start (`'locked'`). Once one gives (its sealed way done), it opens at once; a key unlocks, and searching it is a fresh hold. A sealed one may hold better things (`sealed.rarity`). The snapshot's `crates.jammed` (found jams) and `crates.locked` tell clients which are sealed.

| Kind                                     | Opens                    | Sealed                                               |
| ---------------------------------------- | ------------------------ | ---------------------------------------------------- |
| Crate                                    | 1 s                      | A quarter, jammed (hidden): crowbar, 6 s, loud       |
| Dead explorer                            | 2 s                      | —                                                    |
| Locked trunk                             | 1 s, once unlocked       | Always: a key, picks (6 s, silent) or a sledgehammer |
| Wall niche                               | 1 s                      | A third, sealed: crowbar, 4 s; better burial goods   |
| Bone pile                                | 3 s, loud (10 m)         | —                                                    |
| Sarcophagus                              | Crowbar or two, 6 s      | —                                                    |
| Tool chest                               | 3 s                      | —                                                    |
| Locker, vestry cabinet, Surveyor's cache | 0.5 s                    | —                                                    |
| Sunken satchel                           | 2 s                      | —                                                    |
| Offering box                             | Picks (6 s) or smash     | —                                                    |
| Rat nest                                 | 4 s                      | —                                                    |
| Cocoon                                   | 5 s, or 2 s with a blade | —                                                    |
| Smuggler's stash                         | Crowbar, 3 s, if noticed | —                                                    |
| Reliquary alcove                         | Crowbar, 6 s             | —                                                    |
| Font                                     | Fill a bottle, 2 s       | —                                                    |

What goes wrong reaching into some of them (a rat nest's bite, a cocoon's poison, a bone pile's rats, a sarcophagus's spiders, the alcove's meter cost, the Plague Pit's toll), the stash's chalk sign and the font: [world.md](world.md).

## Where they stand

Every lootable stands where a room's marker puts it: a `crate-<n>` marker is a crate, and a `lootable-<type>-<n>` marker a lootable of that kind (its kind in its name, at the lootable's own centre, its back to the wall; see [asset-pipeline.md](asset-pipeline.md#conventions-1)). `roomCrates` (`src/lib/shared/map/crates.ts`) puts one at every marker the map's rooms have, as placed by hand: nothing is rolled away or turned into another kind. A marker's `holds` names what that one always holds (the Storeroom's key, see [fixed-map.md](fixed-map.md#what-a-rooms-markers-do)).

What a room holds is how room type restricts loot: its markers, and its room kinds ([Room-tagged loot](#room-tagged-loot)). The grey-box rooms list theirs in `LOOT` (`scripts/blender/map/catalogue.py`, see [fixed-map.md](fixed-map.md#the-catalogue)), each against a wall and slid along it to the nearest place clear of doorways, holes, solid parts and the rest, or set just where it is (a sarcophagus on its plinth, a satchel under the water); the hand-built rooms place theirs in their own scripts. **Wet** lootables (`wet: true`, the sunken satchel) may stand in water. `fixed.test.ts` checks each fits where it stands (`fitsWhereItIs`: clear of walls and the others, on floor all over, out of the water unless it is wet) and that every named room but the Parish Walk has some.

## What they hold

Each kind has its own **table** (`loot`: item, how many come together, weight near the start of its level and at the far end) and its own **rarity counts for each level** (`rarity`, three of them: fewest and most of each rarity, and the chance of each more, sliding from near to far). The doc's placements are the rule: a crate holds only common and uncommon things on the first two levels and anything on the third; a sarcophagus can hold rare things on the first level and epic ones from the second; an offering box can hold a rare funeral coin on any level.

`rollLootable(def, tier, depth, rng, sealed)` fills one: roll how many of each rarity (its sealed counts if it is sealed), never both an epic and a legendary, a `prize` (a trunk, an alcove) if it rolled neither of those, draw each from its table by weight without repeats, leave out the commonest if it is more than its slots, and lay them out commonest first.

**Items still to come.** Tables already name the materials, treasure and tools of the round (rags, bone, gun parts, funeral coins...). Until each is added to `ITEMS`, its lines are skipped (`liveEntries`). `PENDING_ITEMS` lists them; a test checks every table line is in one or the other. Adding the item to `ITEMS` and taking it out of `PENDING_ITEMS` puts it in the loot.

**The budget.** More lootables mustn't mean more treasure: `LOOT_BUDGET` is the most treasure (by `value`) each level holds, all its lootables together. After the roll, `trimToBudget` takes stacks of treasure out of that level's lootables, at random, until it is within it. Things put there on purpose (quest items, hints, keys) are added after and never taken. A trunk's or an alcove's prize goes last: everything else on the level is taken first. The caps sit just above what most maps roll, so only the richest are trimmed.

**Loose loot** is drawn from the crate's table (`rollLoose`, `LOOSE_LOOT.rarities`).

### Room-tagged loot

On the fixed map ([fixed-map.md](fixed-map.md)) a lootable rolls from what fits both its kind and the room it is in, so players learn where to hunt for what.

- **Room kinds** (`ROOM_KINDS` in `src/lib/content/lootables.ts`): `parish`, `chapel`, `crypt`, `ossuary`, `works`, `smugglers`, `explorers`, `vermin`, `quarry`, `water`. Each room of the map has one or more (`MapDef.kinds` in `src/lib/content/map/under-parish.ts`: the Priests' Crypt is `parish`, `chapel` and `crypt`); passages and junctions have none.
- **A tagged entry** (`LootEntry.rooms`, the fourth argument of `entry`) is only rolled in a lootable in a room of one of its kinds: candles in `parish` and `chapel` rooms, the pickaxe in `quarry` and `works` rooms. An untagged one is rolled anywhere its lootable is. A lootable in a passage rolls only untagged entries.
- **How it gets there:** `roomCrates` puts the room's kinds on each lootable (`CratePlacement.rooms`), and `Crates.fill` hands them to `rollLootable`, which keeps only what fits (`inRoom`).
- **What is tagged** is what a kind of lootable holds that belongs in some of the rooms it turns up in, not others: in crates, candles, rosaries, candlesticks, chalices, relics, tarot cards and dolls; lamp oil in lockers; the pickaxe, the sledgehammer and rock salt in tool chests; grave dirt in niches. Lootables found in one kind of room (vestry cabinets, tool chests in the lodge, satchels in the water) need no tags: where they stand already says it. Corpses aren't tagged (explorers die everywhere), nor are ammunition and medicine.

## Drop boxes

Not every item has a model to lie on the floor as (materials, treasure). Dropped underground, one of those goes into a **drop box** instead ([#104](https://github.com/JoshuaBelden/undercroft/issues/104)): `LOOTABLES.dropBox`, an iron strongbox (`drop_box.glb`), `dropped: true` so no map ever places one.

- **Where:** `CrateSystem.dropInBox`, called for every drop (`PackSystem.afterRequest`, from the pack screen or the loot screen). A new box goes on the floor `DROP_BOXES.ahead` in front of the player if the floor is there and nothing is in the way, else at their feet, its front to them.
- **Near a box of your own,** anything you drop goes in it (into the first of yours within `DROP_BOXES.reach` with room), models or not; when they are full, a new one. Something with a model, away from any box of yours, lies on the floor as before.
- **Whose:** each box is tagged with the player who dropped into it first (`Crate.box.owner`). Anyone can open and take from any box, but what you drop never goes into someone else's: by theirs, you get a box of your own. The prompt and the loot screen say whose it is ("Wanderer's drop box").
- **Opened** like a crate (half a second, by hand), nothing in it hidden. Closed with nothing in it, it is gone (`Crates.tidy`).
- **Kept apart:** boxes are in `Crates` beside the map's lootables, not among them, so nothing rolls, refills, stows or hides a key in one. They are in every tick (`CratesSnapshot.boxes`: id, position, turn, owner), and the client draws them as they come and go (`Crates.syncBoxes`). A `boxed` event plays `inventory.drop`.

## Admin

- **Teleport** to `lootable-<kind>`: in front of the first of each kind in the map (`testPoints`), and `locked-trunk`, `stuck-crate`.
- **Reset crates** refills everything (seals stay as they are); **Unlock crates** unjams and unlocks everything, finds every stash and fills every font.
- **Give** a crowbar or a key to open what needs one.
- **Clear drop boxes** (`clearDropBoxes`, Items tab): every drop box gone, with what is in it.

## Adding a kind

1. Add its id to `LootableId` and its `LootableDef` to `LOOTABLES`: name, flavor, size, ways, noise, table, counts. A sound for it in `sounds.ts` (`file: 'loot.open'` until it has its own recording).
2. Place it: a `lootable-<id>-<n>` marker in the rooms it belongs in (`LOOT` in `catalogue.py` for a grey-box room), then `pnpm asset:rooms`.
3. Its model: in `art/export/props/`, built into `static/assets/shared/props/`, and its `model` set. Until then it is a box, and its planned model is in `src/lib/content/planned.ts`.
4. A help line for it, and anything new about opening it (a new tool: a field on the item, and a case in `hasTool`).
