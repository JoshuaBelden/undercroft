# The rite: what the quests teach, rite sites, binding Absalom

The rite is how an Affliction is resolved ([affliction.md](affliction.md)). Absalom's renews Father Lenoir's binding, and Fontaine's quests teach it a part at a time ([quests.md](quests.md#the-rite)): by her last quest, The Last Procession, a player knows everything it needs. Whoever carries it all to any **rite site** and holds interact performs it; Absalom comes, and putting it down resolves it.

## Files

| File                                 | What                                                                                                              |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------- |
| `src/lib/content/afflictions.ts`     | `RiteSpec` on each Affliction (data): requirements, what each quest teaches, `reach`, `begin`                     |
| `src/lib/shared/affliction/rite.ts`  | Shared rules: what the quests done reveal, the snapshot, "carries it all", the rite sites (`riteSites`, `siteAt`) |
| `src/lib/shared/affliction/types.ts` | `RiteSnapshot` (part of `AfflictionSnapshot`)                                                                     |
| `server/rite.ts`                     | `RiteDirector`: what the party knows (`taught`), the sites, who can perform                                       |
| `server/systems/rite.ts`             | `RiteSystem`: learning from the party's quests, performing, who may begin it                                      |
| `server/systems/affliction.ts`       | `summon` at the site, `resolve` when it is put down                                                               |
| `server/progress.ts`                 | `Progress`: who has resolved what, kept across expeditions                                                        |
| `src/lib/game/play/rite.svelte.ts`   | The client: the prompt at a site, the banners, the compass's sites                                                |
| `src/lib/ui/RitePanel.svelte`        | What is known of the rite: on the HUD (hidden, just the name and the toggle's binding) and the menu's Rite tab    |
| `src/lib/ui/AfflictionPane.svelte`   | An Affliction on the Afflictions page                                                                             |

## Data

`AfflictionDef.rite` is a `RiteSpec`:

- `requirements`: `{ item, count }[]`, what the holder must carry. Absalom's: 5 candles, 1 chalk, 2 blessed salt, the oath candle (made by hand only: [quests.md](quests.md#the-rite)) and the Hand of Glory.
- `seconds`: how long the holder holds interact.
- `reach`: how near (m, across, on the same floor) a rite site the holder stands.
- `clues`: what the quests teach, in order: `{ quest, text, reveals? }[]`. Once `quest` is done, its `text` is known and the requirement it `reveals` (an item id). Once every clue's quest is done, everything is known, even a requirement no clue names (`revealed`).
- `begin` (optional): a quest `Condition` ([quests.md](quests.md#the-vocabulary)) saying who may begin it. Absalom's: The Last Procession open, and Absalom not yet resolved.

Changing what a rite needs is a change to this data. A new requirement needs an `ItemDef`; one there is only one of is a quest item (`quest: true`, [items.md](items.md#quest-items)), withheld from the map once someone owns it (`Session.withhold`).

## Rite sites

A rite site is a `rite-*` marker in a room (`PieceDef.rites`). `riteSites(layout, pieces)` lists them in world space; `siteAt(sites, position, reach)` is the one a player stands at. Absalom's are in the Vestry (depth 1), and the Drowned Chapel, the Saints' Crypt and the Lower Chapel (the middle of its ring of binding marks) on depth 3, added by `scripts/blender/map/quest_markers.py`. Any of them will do: a party chooses its ground. A new one is a `rite-<n>` empty in a room. Admin teleports: `rite-site`, `rite-site-<n>` (from 1).

## What clients know

Each tick's `affliction.rite` is a `RiteSnapshot`: `requirements` with `null` for those not yet taught, `seconds`, `reach`, `hints` (the lines taught, in order), `performed`, `resolved` and `gated`. A party knows what the quests done by **anyone down there** have taught (`RiteSystem.learn`, each tick, from their quest records). Hidden information is never sent.

On the dashboard the Afflictions page (`Afflictions.svelte`) shows the same from the explorer's own quests: the account view carries each Affliction's `taught` (the quests done that teach it) and `resolved`, and `AfflictionPane` builds the view with `riteSnapshot`, like the server. Each pane has the Affliction's picture, its flavor text, and under "The rite" the lines taught and the [slots](systems.md#slots) of everything it needs (one per thing: five candles are five slots), greyed until the explorer owns that many, a question mark where nothing has been taught yet; under "Where", the rite sites. After the real Afflictions come `UNKNOWN_PANES` panes for ones nobody has met.

Underground, `RitePanel` is shown at the middle of the left edge, including while spectating. It has no background: the Affliction's name in a pill ("Resolved" beside it once it is done), the lines taught in italics, then a line down the left with a tick to each requirement (a slot, greyed unless this player carries some, and who in the party carries it) and, last, "A rite site", with how to begin it. It takes no clicks; it is hidden while a menu or the results are showing.

### The Rite tab

The same `RitePanel`, all of it whether or not the panel is hidden, is the Rite tab of the in-game menu (`GameMenu`, opened by the `inventory` action; see [items.md](items.md#the-in-game-menu)).

### Hiding the panel

- **The setting** is `settings.interface.ritePanel` (on by default), Settings > Interface > Show rite panel.
- **The action** `toggleRitePanel` (Interface; `KeyH`, `PadR3` in `PAD_DEFAULTS`) flips that setting and saves it, and plays `ui.toggle`. It only does anything underground.
- **Hidden,** `RitePanel` draws only its header: the name in its pill and a `KeyCap` of the toggle's binding.

### The compass

Carrying everything the rite needs, before it is done, a player's compass (`Bearings`) points at the nearest rite site instead of the nearest way out (`Rite.sitesWanted`).

## Performing it

There is no holder role: whoever carries every requirement (`carriesAll`) can perform it. Players pool things by dropping them for that person. `RiteSystem.step` runs each tick; a player performs while they are on their feet, hold interact, stand at a rite site, carry everything, may begin it (`begin`, from their quest record: `RiteSystem.mayBegin`), and it hasn't been performed in this expedition.

`PlayerState.performing` counts the seconds and resets if any of that stops. At `seconds`:

- the requirements are used up;
- `RiteDirector.performed` is set, and `performedAt` is the site;
- a `rite` event plays `rite.perform` and a banner for everyone;
- **it summons the manifestation** near the site (`AfflictionSystem.summon`: within `SUMMON_RADIUS` of it, out of the party's way; [affliction.md](affliction.md#the-manifestation)).

**Resolving it:** putting down what the rite summoned resolves the Affliction (`AfflictionSystem.resolve`) **for the eligible only**: those down there whom `begin` holds for. Only they get `resolved` saved (`SessionHooks.onResolved`, straight away: dying afterwards doesn't undo it) and their last quest's `resolve` objective. The Affliction is calmed (no more meter or omens), and a `resolved` event plays `rite.resolve` and a "Bound" banner. Nobody is carried out: they still have to get out past the creatures. Performing it and then dying, or getting out without putting it down, resolves nothing.

The client prompts "to begin the rite" under the same conditions, with its progress, and the panel adds a last step once it is performed: "Put it down", then "Bound".

The map calms the Affliction until Afflictions are laid on maps; tests wake it with `SessionOptions.awake` ([testing.md](testing.md#fixed-map-fixtures)).

## Progress across runs

`Progress` (`server/progress.ts`) keeps, per explorer and Affliction, whether they have resolved it, in the MongoDB collection `progress` (`_id` is `<explorer>:<affliction>`); without a database, in memory until the server restarts. What a player knows of the rite isn't kept there: it is their quests. A player can forget their progress from the Afflictions page (**Reset**: `resetAffliction`, through the game server so the party's cached copy agrees).

## Admin

These need `DEV_MODE`:

- **Reveal all clues** (`revealClues`): everything taught for this expedition, whatever the quests say. **Reset rite progress** (`resetRite`): the rite can be performed again, and the stored progress of everyone in it is forgotten.
- **Teleport** to `rite-site` (or `rite-site-<n>`).
- **Summon manifestation**, **Make it swing / cast a bolt / vanish**, **Banish** and **Put him down** (`fell`: summon and banish in one) in the Affliction group, to try the fight without performing it.
- **Finish quest objectives** and the admin site's quest actions ([quests.md](quests.md#admin)) to open The Last Procession.
