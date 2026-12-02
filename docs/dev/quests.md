# Quests, people on the surface, and Absalom's story

Quests are what the people on the surface ask of the explorers. The first person is **Fontaine** (Dr. Margaux Fontaine), an archaeologist of history and the occult who hired them. Her ten quests teach the game (the basics, rummaging, crafting, room tasks, going deeper, combat) and, one research page at a time, tell why Absalom is there. The tenth is Absalom's rite. The design is in [#17](https://github.com/JoshuaBelden/undercroft/issues/17).

Everything is data, read by one engine. A new quest is data only; a new kind of objective, condition or effect is added to the engine once, and every quest can use it.

## Files

| File                                                                        | What                                                                                                              |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `src/lib/shared/quests/types.ts`                                            | The vocabulary: `Condition`, `Objective`, `QuestDef`, `NpcDef`, `Line`, `QuestRecord`, `QuestEvent`, `QuestBrief` |
| `src/lib/shared/quests/engine.ts`                                           | The engine: pure rules (what is open, advancing, committing, reporting, learned recipes, rooms needed)            |
| `src/lib/shared/quests/tasks.ts`                                            | Which room task's object a player is looking at (client and server alike)                                         |
| `src/lib/content/quests.ts`                                                 | Fontaine's ten quests (`QUESTS`, `QUEST_ORDER`, `MIDDLE`, `RITE_QUEST`)                                           |
| `src/lib/content/npcs.ts`                                                   | The people on the surface (`NPCS`): who, their lines, their quests, what they sell                                |
| `src/lib/content/tasks.ts`                                                  | Room tasks (`TASKS`): room, spot, verb, seconds, noise, sound, what it yields                                     |
| `src/lib/content/quests.test.ts`                                            | Every item, recipe, creature, room, task, quest and Affliction the data names exists                              |
| `src/lib/server/store/quests.ts`                                            | The surface: commit, report, buy from an NPC; `advanceQuests`; older explorers brought in (`questsOf`)            |
| `src/routes/api/quests/+server.ts`                                          | `POST { action: 'commit' \| 'report' \| 'buy' }`                                                                  |
| `server/systems/quests.ts`                                                  | `QuestSystem`: below, events become quest progress, kept at once                                                  |
| `server/systems/tasks.ts`                                                   | `TaskSystem`: room tasks' objects, working them, noise                                                            |
| `server/systems/doors.ts`                                                   | The barred stair (rattles; a charge blows it)                                                                     |
| `server/systems/hazards.ts`                                                 | The quarryman's charge (a placed fuse with `place.blast`)                                                         |
| `src/lib/ui/Contacts.svelte`, `Contact.svelte`, `src/routes/(hub)/contacts` | The Contacts pages                                                                                                |
| `src/lib/ui/QuestPanel.svelte`                                              | Your open quests on the HUD, under the rite panel                                                                 |
| `src/lib/game/play/quests.svelte.ts`, `tasks.ts`                            | The play page's side: quests from the server, room tasks' objects                                                 |

## The vocabulary

**Lines.** Everything someone says or writes is a `Line { id, text }`: an offer, an objective's text, a research page, a greeting. Ids are `<quest>.<part>.<n>` (`moved-dead.offer.2`). An id stays put when its text changes, so a voice can be added later through the audio manager keyed by line id, without touching the data. Add lines at the end of a part, never in between.

**Conditions** (`Condition`), true or not of one explorer: `done` (a quest reported), `open` (offered and not done), `flag`, `resolved` (an Affliction), and `all`, `any`, `not` to combine them. Used by a quest's `requires`, an NPC sale's `when`, and a rite's `begin` ([rite.md](rite.md)).

**Objectives** (`Objective`), each counting up to its `count` (1 when it has none):

| Kind      | Counts                                                          | Fed by                                                     |
| --------- | --------------------------------------------------------------- | ---------------------------------------------------------- |
| `extract` | getting out of that Affliction alive                            | `QuestSystem.left` (that player only)                      |
| `reach`   | reaching level `level` (1 is the top) or deeper                 | the deepest level each tick (`QuestSystem.count`)          |
| `room`    | getting into room `room` of the fixed map (`parish-walk`)       | the room each player is in each tick, once an expedition   |
| `loot`    | a lootable searched the first time (in that Affliction, or any) | `crateOpen` events                                         |
| `craft`   | one of a recipe made below                                      | `CraftSystem.finish`                                       |
| `kill`    | a creature of that kind put down                                | `creatureDie` events (kind from `CreatureDirector.kindOf`) |
| `task`    | a room task done                                                | `TaskSystem`                                               |
| `resolve` | the Affliction's rite resolved                                  | `AfflictionSystem.resolve` (eligible players only)         |

**Quests** (`QuestDef`): `npc`, `title`, `teaches` (the label on the list), `requires`, `offer`, `objectives`, `commit` (items brought back), `page` (the research page), `reward` (`coins`, `xp`, `items`), `teachesRecipes` (recipes kept out of the Library, known while the quest is open and after), `sets` (flags set when it is done).

**NPCs** (`NpcDef`): `name`, `role`, `portrait` (a picture name; a letter stands in until it exists), `greeting`, `voice` (optional: `{ sound, every }`, spoken as their page opens), `quests` (in the order listed), `sells` (`{ item, price, when? }`).

**Voice.** Opening a contact's page plays their `voice.sound` (a `SOUNDS` id in the SFX category whose files are variants, one at random: Fontaine's `fontaine.greeting` is the four recordings `fontaine.voice.1` to `.4`), at most once every `voice.every` seconds per contact (Fontaine: 210), so going back and forth doesn't repeat it. When each last spoke is kept in the browser's storage (`src/lib/ui/greetings.ts`), so a reload doesn't reset it either. To give a contact a voice, add the recordings to `art/sfx`, one `AUDIO_SOURCES` entry with them all as `file`, a sound, and `voice` on the `NpcDef`.

## How a quest goes

1. **Offered** once its `requires` holds. Only open and done quests are ever shown, never a locked one (`status` returns null for those).
2. **Objectives** are met below. **They are shared:** a search, a kill, a craft, a level reached or a room task counts for everyone still down there with a quest that wants it. Getting out counts only for whoever got out.
3. **Kept at once.** Every change is written as it happens (`SessionHooks.onQuests` → `keepQuests` in `server/belongings.ts`, writes in order per explorer). A task done stays done even if its doer dies after. The hub can't change an explorer's quests while they are underground, so the game server writing the whole record is safe.
4. **Committed** on the contact's page: dragging a stack from the stash onto the quest's slot (or Commit, which takes the first stack of it in the stash) gives up as much of it as is still wanted, for good (`commitQuest`, through `changeExplorer`, which now guards `quests` too). **Commitments are each player's own:** everyone brings back their own. What was lent for the descent (the free loadout) can't be committed.
5. **Ready** when every objective is met and everything committed. **Reported** (Report to Fontaine): done, the research page earned, the reward paid (`reportQuest`; experience through `addExperience`, a first `quest:<id>`).

Fontaine's order: one at a time, in `QUEST_ORDER`: each `requires` the one before it done (`MIDDLE` is the eight between the first and the last). The engine still allows several open at once: give them the same `requires` (or an `all`/`any`), and the list shows them together.

**Older explorers** (`questsOf`): one with no quest record starts at the first quest. When the line was rewritten for the fixed map and Absalom, everyone's quests and rite progress were reset once (`src/lib/server/store/migrations.ts`, `absalom-quests-reset`); items, coin and levels were kept.

## Room tasks

A `task` objective names a room task (`TASKS`): something in a named room to hold interact on for 10 to 15 s. The whole time it is loud: heard `noise` away every `every` seconds through creature hearing (`CreatureDirector.hear`, with the worker as the prey), and each pulse is a `taskWork` event the client plays the task's sound for. One works while the others hold the door.

- **The map has the room.** Every room is always in the fixed map. At descent (`Parties.begin`) the party's open tasks go to `Session.questTasks`, which builds the map again with the tasks' objects in it.
- **Where:** at the room's `spot-<name>` marker (`TaskDef.spot`: on the floor, back to a wall) if the room has one; without one, on the dry standing floor nearest the room's middle. `layout.tasks` carries them to clients.
- **Working it:** `TaskSystem.step`, with `PlayerState.tasking`. Interact takes a floor item, a crate or a door first, as on the client. Letting go starts it over. Done (`taskDone`, and `tick.tasks`), it stays done for the run; what it `yields` lies on the floor in front of it, toward whoever did it.
- **Models:** `TaskDef.model` is its object in `shared/props`, standing at the spot with its front to the room: `lift` raises it off the floor (the bell, hung from a beam run out from the wall), `back` moves it toward the wall (or out, negative) to sit against it, and `done` is what stands there once the task is done (the niche broken open, `bricked-niche-open`; without one the object stays as it was). `TaskDef.size` is the object's size: its middle (`taskCentre`, `lift` included) is what a player looks at, and without a model it is drawn as a box in `color`. The bell and the oath's tablet (`oath_carving`, the rubbing's model) are generated props fitted by `PROP_FIT`; the niche is built by `props.py` ([asset-pipeline.md](asset-pipeline.md#props)). Lenoir's tomb, the explorers' satchel, the mausoleum's strongbox and the quarrymen's pick are boxes until they have models.

## What quests open

The quest line is the way the catacombs change for good ([persistence.md](persistence.md)). A quest's `sets` flags (`QUEST_FLAGS` in `src/lib/content/quests.ts`) go on the explorer when it is reported. At descent (`Parties.begin`) the party's flags (anyone's) go to `Session.questTasks`, which lays the map out with them in `MapLayout.flags`; server and client build the world from the same layout, so they agree on what is there.

| Flag                | Set by            | Opens                                                                         |
| ------------------- | ----------------- | ----------------------------------------------------------------------------- |
| `quest.bone-chute`  | The Walls of Bone | A rope down the Bone Chute (Charnel House to the Sorting Vault): depth 1 to 2 |
| `quest.hoist-shaft` | The Carters' Road | The Hoist Shaft's winch: a way out from depth 3                               |

What a room's markers can carry (`quest = "<flag>"`, [fixed-map.md](fixed-map.md#what-a-rooms-markers-do)):

- **A quest door** (a door marker): barred, and only rattles, unless the party has the flag (`DoorSystem.mapBuilt`); then it opens by hand and, opened, is kept open (`Kept.doors`).
- **A quest rope or ladder** (a rope marker): there only with the flag (`buildCollisionWorld`). The sketchbook's map marks it only then (`sketchMap`).
- **A quest way out** (an extract marker, `PieceDef.questExtracts`): there only with the flag.

The rest is locked by things a quest hands you, not by flags: the Family Mausoleum's door takes the **Mausoleum key** (given by Salt for the Carts, used up at the door, the door then kept open); the Saints' Crypt's reliquary crack is choked by **rubble** (a pickaxe, from the quarrymen's lodge in The Carters' Road, or a quarryman's charge: [world.md](world.md#walls)); the drops between depths take **rope and pitons** (By Candle hands out pitons, Fontaine sells more). The markers are added to the rooms by `scripts/blender/map/quest_markers.py`.

**Day one:** with the Storeroom door unlocked, depth 3 can be reached the long way, down the Bone Well's hanging stair, with no quest done (`server/questline.test.ts`). The quests make it quicker.

## Fontaine's stock

`NpcDef.sells`: the makings the store doesn't carry and loot is mean with, each from when the quest that needs it is open (`when: done(<the one before>)`): wax and twine (candles), pitons and lamp oil, metal and nails (pitons of your own), holy water and rock salt (blessed salt), and after The Carters' Road the powder flask, firecrackers and grave dirt (the charge, the oath candle).

## The rite

The last quest's objective is `resolve absalom`. Absalom's rite is taught by the quests: each `RiteSpec.clue` names a quest, and reporting it teaches its line and the requirement it names. By The Last Procession everything is known: 5 candles, 1 chalk, 2 blessed salt, the Hand of Glory (kept, not committed: What They Took has no commit) and an oath candle, made by hand from the recipe What They Took teaches (`teachesRecipes`), in no loot table and never sold. Begun at any rite site by those whose last quest is open ([rite.md](rite.md)).

## The story, quest by quest

| #   | Quest                  | Teaches          | Objectives                                                                | Commit         | Hands over                       | Rite                        |
| --- | ---------------------- | ---------------- | ------------------------------------------------------------------------- | -------------- | -------------------------------- | --------------------------- |
| 1   | Get into the Parish    | Basics           | Find the storeroom key; get into the Parish Walk                          |                | Chalk                            |                             |
| 2   | Lenoir's Tomb          | Rummaging        | Look into Lenoir's tomb (Priests' Crypt); search 6 lootables              |                | Crafting kit; wax, twine to buy  | The oath, sworn on a hand   |
| 3   | By Candle, Never Torch | Crafting         | Make 5 candles below                                                      | 5 candles      | Pitons; pitons, lamp oil to buy  | 5 candles                   |
| 4   | The Explorers' Rope    | Climbing         | Down the Explorers' Crack: the lost crew's survey                         |                | Gloves; metal, nails to buy      |                             |
| 5   | The Walls of Bone      | Room tasks       | Rubbing of the oath (Ossuary Hall)                                        | The rubbing    | Oil bottles; holy water, salt    | Chalk; opens the Bone Chute |
| 6   | Salt for the Carts     | Crafting         | Make 2 blessed salt below                                                 | 1 blessed salt | Mausoleum key, crossbow, bolts   | 2 blessed salt              |
| 7   | The Family's Request   | Keys             | Open the Family Mausoleum; the carters' strongbox                         | The ledger     | Lockpicks                        |                             |
| 8   | The Carters' Road      | Going deeper     | Reach depth 3; ring the bell; put down what answers; the quarrymen's pick |                | A pickaxe; powder, firecrackers  | Opens the Hoist Shaft       |
| 9   | What They Took         | Breaking through | Break the bricked niche (Saints' Crypt); make an oath candle              |                | The oath candle's recipe, charge | The hand, the oath candle   |
| 10  | The Last Procession    | Everything       | Perform the rite at a rite site; put Absalom down                         |                |                                  |                             |

The setting has the feel of Paris's catacombs without naming them: limestone quarries, the dead of the city's cemeteries carried down by night, by candlelight. **Absalom** moves the dead. Father Lenoir bound it with an oath sworn on his own hand, and was buried under the altar with the hand so the oath would hold. The Night Carters, who hauled bones for the parish, robbed his tomb and made the hand a Hand of Glory; the oath broke, and the dead are moving again. Fontaine's quests follow it down a depth at a time, and the rite renews the binding.

## On the surface: the Contacts pages

The Contacts tab (`src/routes/(hub)/contacts`, which shows how many quests are ready to report, or would be once committed: done below with what is still wanted in the stash or loadout, `canComplete` with `committable`) renders `Contacts.svelte`: each NPC as only their portrait (`NpcDef.portrait`, a picture with a transparent background, in `art/images`: Fontaine's is `npc-margaux-fontaine`) and name, centred. Choosing one opens their page, `/contacts/<npc id>` (`contacts/[npc]`, a 404 for an id not in `NPCS`), which renders `Contact.svelte` across the whole page: a large portrait at the upper left with their name, role and greeting, and over the rest three pills. The controller's B goes back to Contacts from there. Both draw the portrait with `ContactPortrait.svelte`: head and shoulders cut off at the bottom, with a bronze trim (`contact.profile.footer`, the same for every contact) laid over the cut.

- **Quests:** open ones, ready to report first. Done ones are listed under them only with the Show completed pill at the bottom of the list. Each shows its offer, its objectives with counts, a slot per thing to bring back (a drop target for the stash beside it, and a Commit pill for keyboard and controller), a Rewards section (coin and experience as lines, items as slots with their tooltip), and Report when ready.
- **Research:** what they have learned: the pages earned, in the order earned (`research`). Each stands on its own, so quests can later be opened together without breaking the story.
- **Store:** what they sell whose `when` holds.

The stash is on the right for Store (the whole of it), and for Quests only while the chosen quest still has something to commit (none asked, all given, or done: no stash, and the quest takes its width). For a quest it is not the whole stash: five slots (`OFFERED`) holding only the stacks the quest still wants, from the stash, then the backpack and quick slots (nothing lent), the rest empty. Its slots are a little smaller than the Loadout's (`--slot-size`), one slot to a cell.

Committing plays `quest.commit`, reporting `quest.done`.

## Tracking

One open quest is followed: the one the player chose with Track on the contact's page (shown only with more than one open), kept in the settings store (`interface.trackedQuest`), or, when that is unset or no longer open, the first open one (`trackedQuest`). It has a yellow dot (`--launch-bright`) before its title in the list and in `QuestPanel`, which shows it first. A contact's list shows selected quests in bold; done ones only with Show completed.

## Underground

The server sends each player a `quests` message (their open quests as `QuestBrief`s, and the recipes quests taught them) on arriving and whenever they change. `QuestPanel` shows up to three under the rite panel (only the Affliction's name, for a quest's rite the player wasn't sent for: [rite.md](rite.md#a-quests-rite)), those with something left to do below first, objectives ticked off, then a line per thing to bring back (`QuestBrief.bring`), ticked off when the player carries enough of it (`carriedCount`). With every objective met and everything carried it says "Head back to the surface: you have everything", or, with nothing to bring, "Report back on the surface". On the contact's page such a quest is labelled Ready to commit, and Commit takes the first stack from the stash, then the backpack and quick slots. It follows the rite panel's setting and binding (Settings > Interface > Show rite and quest panel, `toggleRitePanel`).

## Adding

- **A quest:** add a `QuestDef` to `LIST` in `src/lib/content/quests.ts` and its id to its NPC's `quests`. Run the tests: `quests.test.ts` checks every reference.
- **An NPC:** add an `NpcDef` to `src/lib/content/npcs.ts`, and their portrait to `art/images` (`pnpm asset:images`).
- **A room task:** add a `TaskDef` to `src/lib/content/tasks.ts` (a room of the map, `MapDef.rooms`, and a sound) and a `task` objective naming it. `quests.test.ts` checks every task's room is in the map. To stand its object somewhere other than the room's middle, give the room a `spot-<name>` empty in Blender ([asset-pipeline.md](asset-pipeline.md#conventions-1)), export it and run `pnpm asset:rooms`; commit the .blend in the art repo.
- **An objective kind:** add it to `Objective` and, if new events feed it, to `QuestEvent`; match them in `matches` (`engine.ts`); feed the event from the server (`QuestSystem.happened`). The engine tests cover the rules.
- **A condition kind:** add it to `Condition` and `test` (`engine.ts`), and to `conditions` in `quests.test.ts` if it nests.

## Admin

In-game (dev mode): **Finish quest objectives** (`questObjectives`: every open quest's, or one `quest`), **Set flag** (`questFlag`, for everyone down there; `absalom.level-3-open` unbars the stair from the next descent), **Put him down** (`fell`: summon and banish, so the lantern lies by you), and teleports to each `task-<id>`, the `tomb` and the `lantern`.

On the admin site, a member's page can set a quest done or open again, set and clear flags, and reset their quests.
