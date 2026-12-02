# Chalk marks

Explorers draw marks on walls, floors and ceilings with chalk, to find their way and to tell each other things. A mark lasts the whole expedition, everyone in it sees it, and only whoever drew it can rub it out. On a fixed map the newest `MARKS.kept` (30) are kept for the host's later expeditions ([persistence.md](persistence.md)). Marks are lit only by lamps, so they cost nothing against the light budget and can't be seen in the dark.

## Files

| File                                 | What                                                                |
| ------------------------------------ | ------------------------------------------------------------------- |
| `src/lib/content/marks.ts`           | `MARK_SYMBOLS`, `DEFAULT_MARK_WHEEL`, `markWheel()`, `MARKS` tuning |
| `src/lib/content/items.ts`           | `ChalkSpec` (`chalk: { marks }` on an item)                         |
| `src/lib/shared/items/inventory.ts`  | `wearChalk`: a mark drawn wears the stick in the hand               |
| `src/lib/shared/items/pickup.ts`     | `lookedAtMark` (which mark interact erases), `markInSight`          |
| `src/lib/shared/items/types.ts`      | `MarkSnapshot`, the `mark` and `rub` events                         |
| `server/marks.ts`                    | `Marks`: the expedition's marks; `check` validates a new one        |
| `server/systems/marks.ts`            | `MarkSystem`: `draw()` (drawing), `step()` (erasing)                |
| `src/lib/game/items/Marks.ts`        | Decals on the stone, the chalk textures, the nearest mark           |
| `src/lib/ui/MarkWheel.svelte`        | The chalk wheel                                                     |
| `src/lib/ui/MarkGlyph.svelte`        | One symbol drawn from its strokes (the wheel and the dialog)        |
| `src/lib/ui/ChalkWheelDialog.svelte` | Choosing your eight, from the Loadout page                          |
| `src/routes/api/explorer/marks`      | Saving the wheel (`setMarkWheel` in `store/explorers.ts`)           |
| `src/lib/ui/MarkLabel.svelte`        | Who drew the mark you are close to                                  |

## Symbols

A symbol is like an emote: an entry in `MARK_SYMBOLS` with an `id`, a `name` (shown on the wheel) and `strokes`, polylines in a unit square (x right, y down). The same strokes draw the wheel (SVG) and the mark (a canvas texture), so a symbol needs no art.

The wheel holds eight (`MARK_WHEEL_SIZE`), top first and clockwise. A new explorer has `DEFAULT_MARK_WHEEL`: the four arrows where they point, Danger (!), Unknown (?), Been here (circle) and Dead end (cross). Every symbol in `MARK_SYMBOLS` is free for anyone to put on their wheel.

## Choosing your wheel

1. **Loadout page:** the Chalk wheel button in the loadout panel opens `ChalkWheelDialog`. Pick a place, then a symbol; one already elsewhere on the wheel swaps places. Reset to default puts back `DEFAULT_MARK_WHEEL`. Nothing is kept until Save. It is read-only while underground or ready, like the loadout.
2. **Saving:** `POST /api/explorer/marks` with `{ wheel }`. `cleanMarkWheel` (content, shared by everyone) accepts only exactly eight known, distinct ids. `setMarkWheel` stores it as `ExplorerDoc.markWheel`, refused while underground or ready, so the wheel that goes down is the one they had when they readied. `ExplorerView.markWheel` is the wheel as it applies (`markWheel(saved)`: the saved one, or the default if none was saved or it no longer checks out).
3. **Descent:** `Parties.begin` reads the wheels with the loadouts (`markWheels` in `server/belongings.ts`) and passes each to `Session.addPlayer`. The player keeps it (`Player.markWheel`); `welcome` carries it to the client (on a reconnect too), and the play page draws the chalk wheel from it. `Marks.check` refuses any symbol that isn't on the drawer's wheel.

To add a symbol: add it to `MARK_SYMBOLS` (id, name, strokes); it shows in the dialog for everyone at once. To change what new explorers start with, swap it into `DEFAULT_MARK_WHEEL` (keep eight). Removing a symbol is safe: a saved wheel that names it no longer checks out, so that explorer is back on the default until they choose again.

## Chalk

An item with `chalk: { marks }` draws. The basic chalk has `marks: 1`: each mark uses up a stick (`wearChalk` calls `spendHeld`, and an emptied quick-use slot sends the hand back to the primary weapon). A chalk with more marks keeps count in `ItemStack.uses` (set to 0 by `newStack`) and spends the stick when it reaches `marks`; when two stacks merge, the target's count is kept.

## Drawing

1. With chalk in the hand, the client raycasts from the eye (`aimRay`) into the visible map (`MapRenderer.root`, `MARKS.reach`). While it hits, the prompt says "[attack key] to draw a mark".
2. Holding attack opens the chalk wheel. It uses `LocalPlayer.openWheel`, so the mouse moves its pointer and attack and aim are held back from the simulation. Chalk has no melee or firearm spec, so the attack frames before it opens do nothing. The quick-use wheel and the chalk wheel never open together.
3. Letting go over a symbol raycasts again and sends `{ type: 'mark', symbol, position, normal }` (world space, the normal turned toward the player). Drawing isn't predicted: the mark appears when the server's list comes back.
4. The server (`MarkSystem.draw`, `Marks.check`) refuses unless the player holds chalk and can use their hands (not downed, swimming, climbing, bandaging, reviving, or in a crate). The symbol must be on their wheel, the point within reach and facing them, and no mark within `MARKS.minSpacing`. The visible stone can sit off the collision boxes, so a collider has to be there: the segment from the eye on past the point must hit one, no nearer than `MARKS.tolerance` short of it. That also means nothing stands in the way.
5. It works out `up`. On a wall that is world up laid onto the surface; on a floor or ceiling it is the way the player faced, so a floor arrow points where they looked. Then it stores the mark with the drawer's id and gamer tag, wears the chalk, raises a `mark` event (the scratch, heard by everyone near) and calls `creatures.hear` with `MARKS.noise`. Finally it broadcasts the whole list.

Past `MARKS.max` marks in one expedition, the oldest goes.

## The list on the client

The server sends `{ type: 'marks', marks }`, the whole list, whenever it changes. A player also gets it straight after `welcome`, including on a reconnect, and an empty list after an admin regenerate. Marks change rarely, so they cost nothing per tick. `connection.marks` keeps the latest list, because the expedition can start while the dashboard is still showing; `/play` applies it with the welcome.

## Rendering

`Marks` (`src/lib/game/items/Marks.ts`) diffs the list by id. For each new mark it casts a ray from just off the surface back along the normal into the map, and builds a `DecalGeometry` on the mesh it hits, oriented by `normal` and `up` and sized `MARKS.size`. The decal is 0.6 m deep, so it wraps over bumpy stone. The map loads asynchronously, so marks wait until it is there. A mark with no stone found after a few seconds is drawn as a flat square instead. At most a few are placed per frame.

Each symbol has one material: a `MeshStandardMaterial` in chalk white whose texture is drawn on a canvas. The strokes go down in three slightly shaky passes, then grain breaks up the alpha the way chalk skips over pits. The drawing is seeded by the symbol, so it looks the same for everyone. The material is transparent, doesn't write depth, and has a polygon offset so it never fights the wall. It is lit like the stone, so it only shows in lamplight.

## Who drew it, and erasing

- **Label:** `Marks.nearest` is the closest mark within `MARKS.labelRange` that is in front of you, faces you and is in sight (`markInSight`). The marks feature (`src/lib/game/play/marks.svelte.ts`, [play.md](play.md)) projects it to the screen and shows `MarkLabel` under it, with the drawer's name or "You". Only one shows at a time.
- **Erasing:** only your own marks. `lookedAtMark` (shared, `MARKS.eraseAngle`, only marks `by` you) picks the one interact would erase; floor items and crates come first. Holding interact on it counts `PlayerState.erasing` up on the server (`stepMarks`, like `opening` for crates). At `MARKS.eraseSeconds` the mark is removed, with a `rub` event and a new list. The client shows "[E] to erase your mark" with the same rule and the progress.

## Tuning

`MARKS` in `src/lib/content/marks.ts`: `reach`, `size`, `tolerance`, `minSpacing`, `max`, `labelRange`, `eraseSeconds`, `eraseAngle`, `noise`. Sounds: `chalk.draw` and `chalk.rub` in `src/lib/content/audio/sounds.ts` (not recorded yet: silent).

## Admin

"Clear chalk marks" in the admin panel's Items group (`clearMarks`, dev mode only) rubs out every mark.

In the admin app, a member's page shows their chalk wheel under Explorer, with "Reset chalk wheel" (`resetMarkWheel`, audited) when they chose their own. It takes effect from their next descent.
