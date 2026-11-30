# The explorer's map

Each explorer draws their own map, in a sketchbook carried in the pack. Standing still with the map open and holding Sketch draws what is around them; standing next to a teammate and holding Show copies each map into the other. Nobody else's walking changes your map. The first design discussion is [#51](https://github.com/JoshuaBelden/undercroft/issues/51); the sketchbook that keeps its map is the pivot's (`docs/handoff-pivot.md`, The map as an item).

The decisions behind it:

- **Earned:** no sketchbook, no map. It is an item (`notebook`, named Sketchbook, 35 coin in the store) taking a backpack slot and weight.
- **Kept in the sketchbook:** what is drawn is part of the item (`ItemStack.sketch`). It goes where the sketchbook goes: out of the catacombs into the stash, down again next expedition, onto the floor when dropped and into whoever picks it up. Lost with it, and the area has to be mapped again.
- **One map each:** a sketchbook is of the map it was first drawn in (`Sketch.map`), and can't be opened on another.
- **Drawn by hand:** walking uncovers nothing. A sketch takes `SURVEY.sketchSeconds` standing still, is heard (`SURVEY.sketchNoise`) and leaves you exposed (nothing pauses).
- **Shown, not given:** showing it to a teammate close by (`SURVEY.shareRange`, both with sketchbooks of this map, or blank) merges the two, both ways.
- **No live teammates** on the map: you know where they were when they showed you theirs.
- **The minimap** shows the sketch round you, bottom right, wherever you stand on a part that is drawn; drawing more needs the map open.
- **The surveyor** (a friendly creature, [creatures.md](creatures.md#the-surveyor-friendly-wanders-invulnerable)) wanders the catacombs, and everywhere he has been is in his map. Holding interact on him draws it into your sketchbook once (`SurveySystem.reveal`).
- It is the Map tab of the in-game menu, beside Pack and Rite ([#102](https://github.com/JoshuaBelden/undercroft/issues/102)).

## Files

| File                                    | What                                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `src/lib/content/map/survey.ts`         | `SURVEY` tuning: sketch and show times, reach, noise, range, the screen's zoom, the minimap          |
| `src/lib/content/map/under-parish.ts`   | `titles`: each room's name and banner line (`minor` for a junction: named, no banner)                |
| `src/lib/content/items.ts`              | `notebook` (the Sketchbook), with `survey: true`                                                     |
| `src/lib/shared/map/plan.ts`            | The floor plan: `planData` (built), `readPlan`, `sketchBlocks` (what one sketch draws), `sketchMap`  |
| `src/lib/shared/map/plans.generated.ts` | `PLANS`, each fixed map's plan, written by `scripts/build-plans.ts` (`pnpm asset:rooms`)             |
| `src/lib/shared/map/sketch.ts`          | The sketch in the item: `sketchbookFor`, `drawInto`, `shareSketches`, `withoutSketches`, base64 bits |
| `src/lib/shared/map/fixed.ts`           | `whereaboutsLookup`: the room (or passage) a position is in, its name and depth                      |
| `server/systems/survey.ts`              | `SurveySystem`: `step` (the holds, and sending your map when it changes), `sketch`, `show`; admin    |
| `src/lib/ui/MapPane.svelte`             | The Map tab: the page, zoom and pan, the Sketch and Show holds                                       |
| `src/lib/ui/MapTools.svelte`            | Its buttons in the menu's header: Up, the depth, Down, Find me                                       |
| `src/lib/ui/mapView.svelte.ts`          | `MapView`: where the page looks (depth, centre, zoom, following you), shared by the two              |
| `src/lib/ui/mapSketch.ts`               | Drawing the page (and the minimap) on a canvas                                                       |
| `src/lib/ui/Minimap.svelte`             | The minimap, bottom right, and the room and depth under it                                           |
| `src/lib/game/play/survey.svelte.ts`    | The `survey` message, the map, where you are on it (`place`), whether here is drawn (`hereDrawn`)    |
| `src/routes/play/+page.svelte`          | Opening it (`toggleMap`), the minimap, the room banners (`checkRoom`)                                |

## The floor plan

A fixed map's plan (`plan.ts`) is where there is floor on each of its depths, seen from above on a 1 m grid: rock, floor or water. It is worked out when the rooms are built: `scripts/build-plans.ts` (run by `pnpm asset:rooms`, after the rooms) builds the nav grid over the map's rooms from every room's spawns, so the rooms reached only by rope or by swimming are in it and the roofs nothing walks on aren't, and puts each nav point on its depth (`tierLookup`: the room it is in). A cell is floor if a point in it is dry, water if they all are wet. It is stored run-length in `PLANS` (about 50 KB for the Under-Parish).

The plan is cut into **blocks**, 4 m square (`BLOCK`), on each depth: the most a sketch draws at a time, and what a sketchbook records (1673 for the Under-Parish). Each block keeps the floor point nearest its middle, which a sketch has to see.

## Sketching (`sketchBlocks`)

1. The player holds Sketch on the map screen. The client sends `survey: 'sketch'` in every input frame while it is held (`LocalPlayer.survey`); the map screen's panel stops movement, so they stand still.
2. Each tick, `SurveySystem.step` counts `PlayerState.sketching` up while they hold it, can use their hands (`canUseHands`), carry a sketchbook of this map or a blank one (`sketchbookFor`) and move slower than `SURVEY.stillSpeed`. Anything else sets it back to 0.
3. At `SURVEY.sketchSeconds`, `sketchBlocks` works out what goes down: only what they can see. The block they stand in, then out from it, block by block across their depth, each block whose floor point (at chest height, or near the floor in a crawl) is no more than `SURVEY.sketchRange` metres from the eye and in clear sight (`segmentBlocked`). Nothing is reached through a block that didn't go down, so a corner or a pillar stops the pencil.
4. The blocks are drawn into the sketchbook (`drawInto`: a blank one becomes this map's), a `sketch` event plays the pencil (heard by the others near), and creatures hear it (`SURVEY.sketchNoise`).
5. `sketching` stays at -1 until the hold is let go, so holding on doesn't sketch again.

## Showing a map

Holding Show (`survey: 'share'`) counts `PlayerState.sharing` the same way, while `partner` finds a teammate: the nearest other player within `SURVEY.shareRange`, on their feet, with a sketchbook of this map (or a blank one). At `SURVEY.shareSeconds`, `shareSketches` puts every block either has into both, and a `showMap` event turns the pages.

## The sketchbook

`ItemStack.sketch` is `{ map, drawn }`: the fixed map's id, and its drawn blocks. A block is kept by where it is, not by its place in the plan's list, so a sketch survives the map being rebuilt: each map has a frame (`MapDef.frame`, a `SketchFrame`: a square of blocks round the map, the same on every depth, fixed for good), and a sketch is a bit for each block of it, depth 1's square first, written as runs (off and on in turn, each a varint) in base64. `sketchSpace` ties a plan to its frame (each plan block's bit); `drawnBlocks` and `encodeDrawn` go between the two. A whole Under-Parish is about a kilobyte; a test keeps every block of the plan inside the frame. A sketchbook holds one map: `sketchbookFor` picks the first one carried that is of this map, or else the first blank one, and `drawInto` makes a blank one this map's on its first sketch. It persists with the item wherever items persist (the stash and the loadout, a guest's own save through `sanitizeStack`, which checks it).

## On the wire

- **The tick leaves it out.** Every player's inventory goes to everyone in each tick, so `withoutSketches` takes the sketch off each sketchbook first (the same object when there is none).
- **`{ type: 'survey', book, drawn }`** is each player's own: whether they carry a sketchbook this map can be drawn in, and what is in it. `step` sends it whenever it changes (a sketch, a show, the surveyor, a sketchbook picked up or dropped), and it goes to a player arriving or coming back.

Known gap: the client has the whole layout ([#35](https://github.com/JoshuaBelden/undercroft/issues/35)), so the blank page only hides the map on screen.

## The screen

The map is the **Map tab** of the in-game menu (`GameMenu`, see [items.md](items.md#the-in-game-menu)), between Pack and Rite, shown only with a sketchbook of this map (or a blank one) in the pack. The `map` action (M) opens the menu on it (`toggleMap`), and puts the menu away when the Map tab is already showing; the tab pill, or LB/RB, get there from the other tabs. Without one M does nothing but the HUD saying "No sketchbook to draw a map in" for a moment. Close (a pill at the bottom right of the menu), B, the pack key or going down put it away. Each time the tab shows, a fresh `MapView` opens it on your depth, centred on you, and it follows you until the page is dragged. `map.open` and `map.close` play as the tab comes and goes (`mapShowing` in the play page). On the Map tab you stand still (the movement keys don't walk, as they do on the other tabs: sketching needs you still).

The tab's own buttons are pills in the middle of the menu's header (`MapTools`): Up, the depth, Down and Find me. The page and the Sketch and Show holds are the tab's pane (`MapPane`); the menu is as big as the map while it shows.

- **Page:** `drawSketch` (`mapSketch.ts`) draws on a canvas, north up: squared paper a block to a square, the drawn blocks' floor washed in (water blue-grey, with waves), and the walls traced in pencil along the edge of the floor, in straight runs that wobble the same way every time (seeded by position). What a depth's drawn blocks come to is worked out once per sketch (cached), so the page and the minimap only draw what is in view each frame. Labels (`sketchMap`) show once their block is drawn: room names (`titles`, junctions smaller), the ways out (a ladder in a ring: extract markers and exit ropes), and ropes between depths (an arrow, "rope to depth 3", at both ends). Chalk marks in drawn blocks (their strokes, from `MARK_SYMBOLS`), you as a red arrowhead, and a compass.
- **Depths** one at a time; PageUp/PageDown or the Up and Down buttons in the header (on a controller, LB/RB switch the menu's tabs: the D-pad reaches the buttons).
- **Zoom:** the wheel over the page, `mapZoomIn`/`mapZoomOut` (keys and the triggers), between `SURVEY.zoom.min` and `max` pixels per metre. The last zoom is kept (`settings.interface.mapZoom`). **Pan:** drag the page, or the right stick. Find me brings it back to you.
- **Holds:** Sketch and Show are pill buttons held with the mouse, or with `sketchMap` and `showMap` (E and R), or X and Y on a controller (the menu's `holding`, while the Map tab shows; see [controller.md](controller.md#menus)). Whichever is down is sent to the server; the buttons fill as `sketching` and `sharing` come back.

## The minimap

`Minimap.svelte`, bottom right above what is in the hand: the same drawing, small (`SURVEY.minimap`: 180 px, 4 px a metre), north up and centred on you, in a round window with a thin border. It has no paper: the walls, water and names are drawn in white and you and the marks in red (`OVERLAY` in `mapSketch.ts`) over the game, which the window dims a little. No squared paper, compass or small words. It shows while you carry a sketchbook of this map and the block you stand in is drawn (`Survey.hereDrawn`), and not while a panel is open. Under it, the room you are in (the last room, in a passage) and "Depth N". Only to look at: drawing needs the map open.

## Room banners

Walking into a room of a fixed map shows its banner: its name and line (`MapDef.titles`) and "Depth N". `whereaboutsLookup` finds the room a position is in by the placements' bounds, the same way the depth is found (`placementLookup`: a room before a passage, the higher floor, the smaller); passages and junctions (`minor`) show none. Reaching a new depth for the first time shows "Depth N" instead.

## Sounds

`map.open` and `map.close` (the sketchbook), `map.sketch` (the pencil: your own in your hands, others' where they stand; the `sfx_scribble` recording, `map.scribble`) and `map.show` (pages), in `src/lib/content/audio/sounds.ts`. `map.show` is not recorded yet (silent).

## Admin

In the admin panel's Map group (dev mode only): **Reveal whole map** draws every block into your sketchbook (`revealMap`) and **Clear map** wipes it, blank again (`clearMap`).

## Extending it

- **A room's name or banner line:** `titles` in the map's `MapDef`.
- **A new kind of label:** add it to `PlanLabel['kind']`, make it in `sketchMap` and draw it in `mark()` in `mapSketch.ts`.
- **A new map:** add it to `MAPS`; `pnpm asset:rooms` plans it.
- **Tuning:** `SURVEY` in `src/lib/content/map/survey.ts`.
- **Later ideas** from the discussion: sanity smudging the map, Afflictions acting on it (as data), needing light to read it, rope laying out a route (#29), copying a sketch into a blank sketchbook.
