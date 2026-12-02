# What the catacombs remember

The map is the same every expedition, and what explorers leave in it can stay there. Persistence is by **host**: every expedition a party goes on is its host's (the party's leader, `Party.leader`), so whatever anyone in the party leaves is kept under the host, and every later expedition that host leads finds it where it was left, whoever comes along. A guest's own expeditions, as host, have their own catacombs. The design is in `docs/handoff-pivot.md` (Persistence: the catacombs remember).

What is kept so far:

- **Pitons** hammered in ([world.md](world.md#pitons)), each an anchor where it went in.
- **Ropes tied** to an anchor ([rope.md](rope.md)): which anchor, the rope item, who tied it. A rope untied (its item back in someone's pack) is forgotten. A laid rope (paid out along the floor) is not kept: it is the way back, for one expedition.
- **Locked doors, gates and quest doors opened** (a door with a `key`, a gate, or a door with a `quest` flag): unlocked for good, standing open next time. Named by `doorKey` (its room and its marker there, `sewer:door-0`), so a renumbering of the map's doors doesn't lose them. A plain door, which opens by hand anyway, starts shut again. The lootable that always holds such a door's key in its room (`CratePlacement.holds`: the Storeroom's body by the Sewer door) isn't in the map at all once the door is kept unlocked: `Session.remember` builds the map again without it (`keyNotNeeded`).
- **Chalk marks** ([marks.md](marks.md)): the newest `MARKS.kept` (30), each with the explorer who drew it (`KeptMark.owner`: a player id lasts one expedition). Put back with no drawer; when that explorer arrives (`MarkSystem.joined`) they are theirs again, to rub out. Drawing or rubbing one out keeps them again.
- **Walls brought down** in the rooms (rubble broken, a false wall pried, a web cut: `wall-*` markers, [world.md](world.md#walls)), by id (`<room>:<marker>`). Put back down by `WallSystem.remember`.

What a quest opens (a rope down the Bone Chute, the Hoist Shaft's way out) isn't kept here: it goes with the quest, for any party with someone who has done it ([quests.md](quests.md#what-quests-open)).

Only on a fixed map (`MapLayout.map`): it is kept by host and map.

## Files

| File                            | What                                                                                                                         |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `server/catacombs.ts`           | `Catacombs`: what each host's expeditions left, by host explorer and map (`catacombs` in MongoDB): `kept`, and `keep` a part |
| `src/lib/shared/items/types.ts` | `Kept` (`ropes`, `doors`, `marks`, `walls`), `KeptRopes`, `KeptMark`: as kept                                                |
| `server/systems/doors.ts`       | `DoorSystem.remember`, `keep` on a locked door opening, `doorKey`                                                            |
| `server/systems/marks.ts`       | `MarkSystem.remember`, `kept`, `joined` (marks theirs again)                                                                 |
| `server/systems/ropes.ts`       | `RopeSystem.remember` (put them back), `kept`, and `changed(keep)` telling the session                                       |
| `server/session.ts`             | `remember`, `host`, `mapId`, and the `onKeep` hook                                                                           |
| `server/parties.ts`             | `descend` (the host, and keeping on `onKeep`) and `begin` (reading it back)                                                  |

## How it flows

1. **The descent** (`Parties.descend`): the host is the party's leader as it goes down; `session.host` is their explorer.
2. **Before anyone arrives** (`Parties.begin`): `Catacombs.kept(host, map)` is read with the loadouts, and `session.remember` puts it back, after `questTasks` (which builds the map again): the pitons as anchors and the ropes tied again (a rope on a piton that isn't there any more is left out), the locked doors open, the marks on the walls. It does nothing once a player is in.
3. **Down there:** a piton going in or a rope tied or untied, a locked door opened, a mark drawn or rubbed out, calls `onKeep` with that part as it is now (`{ ropes }`, `{ doors }`, `{ marks }`); the party keeps it under the host (`Catacombs.keep`, that part written over). Remembering on the way in, and gathering a laid rope, keep nothing.
4. **A new piton's id** comes after the kept ones (`piton-<n>`): a tied rope names its piton by id.

Without a database the catacombs are kept in memory, so they last until the server restarts. The desktop app's save (LocalDb) keeps them like any other collection.

## Admin

**Clear ropes** (the admin panel) takes every laid and tied rope and piton out of the expedition, and out of the host's catacombs too; **Clear chalk marks** does the same for marks. **Forget unlocked doors** has the host's catacombs forget the locked doors opened: they are locked again from the next expedition (**Open the doors** keeps nothing).

## Extending it

Something else to keep (cleared webs, a pumped-out room, what a quest changed): add a part to `Kept`, put it back in `Session.remember` from its system, and call `onKeep` with that part whenever it changes down there. A part is written over whole, so keep it small.
