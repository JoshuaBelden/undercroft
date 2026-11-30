# What the catacombs remember

The map is the same every expedition, and what explorers leave in it can stay there. Persistence is by **host**: every expedition a party goes on is its host's (the party's leader, `Party.leader`), so whatever anyone in the party leaves is kept under the host, and every later expedition that host leads finds it where it was left, whoever comes along. A guest's own expeditions, as host, have their own catacombs. The design is in `docs/handoff-pivot.md` (Persistence: the catacombs remember).

What is kept so far:

- **Pitons** hammered in ([world.md](world.md#pitons)), each an anchor where it went in.
- **Ropes tied** to an anchor ([rope.md](rope.md)): which anchor, the rope item, who tied it. A rope untied (its item back in someone's pack) is forgotten. A laid rope (paid out along the floor) is not kept: it is the way back, for one expedition.

Only on a fixed map (`MapLayout.map`): it is kept by host and map.

## Files

| File                            | What                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| `server/catacombs.ts`           | `Catacombs`: what each host's expeditions left, by host explorer and map (`catacombs` in MongoDB) |
| `src/lib/shared/items/types.ts` | `KeptRopes`: the pitons and tied ropes, as kept                                                   |
| `server/systems/ropes.ts`       | `RopeSystem.remember` (put them back), `kept`, and `changed(keep)` telling the session            |
| `server/session.ts`             | `rememberRopes`, `host`, `mapId`, and the `onRopes` hook                                          |
| `server/parties.ts`             | `descend` (the host, and keeping on `onRopes`) and `begin` (reading them back)                    |

## How it flows

1. **The descent** (`Parties.descend`): the host is the party's leader as it goes down; `session.host` is their explorer.
2. **Before anyone arrives** (`Parties.begin`): `Catacombs.ropes(host, map)` is read with the loadouts, and `session.rememberRopes` puts the pitons into the world as anchors and ties the ropes again, after `questTasks` (which builds the map again). A rope on a piton that isn't there any more is left out. It does nothing once a player is in.
3. **Down there:** a piton going in, or a rope tied or untied (`RopeSystem.changed(true)`), calls `onRopes` with everything there now; the party keeps it under the host (`Catacombs.keepRopes`, the whole state, written over). Remembering on the way in, and gathering a laid rope, keep nothing.
4. **A new piton's id** comes after the kept ones (`piton-<n>`): a tied rope names its piton by id.

Without a database the catacombs are kept in memory, so they last until the server restarts. The desktop app's save (LocalDb) keeps them like any other collection.

## Admin

**Clear ropes** (the admin panel) takes every laid and tied rope and piton out of the expedition, and out of the host's catacombs too.

## Extending it

Something else to keep (opened doors, relit lamps, cleared webs, chalk marks): add it to what `Catacombs` stores, put it back before anyone arrives (as `rememberRopes` does), and call a hook whenever it changes down there.
