# Unit tests

Unit tests run with [Vitest](https://vitest.dev). They cover the shared game logic (`src/lib/shared/`) and the game server (`server/`): no renderer, audio, browser or real database. There are no browser or Playwright tests.

```
pnpm test           # run every test once (what the quality gates mean)
pnpm test:watch     # rerun the affected tests on save
pnpm test nav       # only test files whose path contains "nav"
pnpm test:coverage  # run them with a coverage report
```

`pnpm test` must pass, along with `pnpm check` and `pnpm lint`, before a change is done. A change to shared or server logic comes with tests for it.

## Coverage

`pnpm test:coverage` prints a table per file (statements, branches, functions, lines, and the uncovered line numbers) and writes a browsable report to `coverage/index.html` (gitignored). Only the code meant to be unit tested is counted: `src/lib/shared/` and `server/` (`vitest.config.ts` `coverage.include`), less the fixtures and generated files, and the server's process wiring: `server/index.ts` (the WebSocket server, signals, startup), `db.ts` (the MongoDB connection), `config.ts` and `log.ts`. Those only do anything in a running server; start it to check them (`pnpm dev:server`).

The aim is at least 80% of lines, and it is well above that (about 97% of lines and 84% of branches). There is no threshold that fails the run: use the report to find untested rules, not to chase a percentage. What is left uncovered is mostly odd side cases (a store failing halfway, a creature stuck on geometry) that would take a lot of test code for little.

## Where tests live

Next to the code, named after it: `src/lib/shared/map/nav.ts` is tested by `src/lib/shared/map/nav.test.ts`, `server/session.ts` by `server/session.test.ts`. Vitest picks up `src/**/*.test.ts` and `server/**/*.test.ts` (`vitest.config.ts`). Test files are type-checked by `pnpm check` and linted like any other file. Nothing imports them, so they never reach a build.

Fixtures (only test files import them):

`src/lib/shared/testing/maps.ts`

- `realMap(seed)`: the fixed map laid out the way the server lays it out (`fixedLayout`): its rooms, a lootable at every marker.
- `realWorld(layout)`: its collision world.
- `standTestWalls`, `standTestGate`, `standTestBarredStair`, `standWall` and `TEST_WALL`: content no room has yet, stood in the map by a test (see [Fixed-map fixtures](#fixed-map-fixtures)).
- `worldOf(colliders, volumes?)` with `box(center, size)`, `volume(kind, center, size)` and `FLOOR`: a small hand-built world for exact numbers (a cube on a floor, a ledge, a pool of water).

`src/lib/shared/testing/items.ts`

- `addTestItems()` and `removeTestItems()` (in `beforeAll` and `afterAll`): put `TEST_ITEMS` in `ITEMS` for one test file, for kinds of thing the game has no item of yet: `test.kneepads` (gear, wearing by the second) and `test.rags` (a material).

`server/testing/harness.ts`

- `newSession(seed, hooks?, affliction?, options?)`: a real `Session` on the fixed map, starting in the Sewer (it picks its seed with `Math.random`, which this pins).
- `useSessions(defaults?)`: call it at the top of a test file for an `open(seed, hooks?, affliction?, options?)` that makes one (with `defaults`, the `SessionOptions` every session in the file gets), with time faked and dev mode on for each test, and every session it opened stopped after it.
- `kit([item, count]...)`: a pack holding those items.
- `Diver`: a player in it, on a `FakeSocket` that keeps what it was sent (`socket.last('tick')`, `socket.all('marks')`). `hold(input, seconds)` sends input frames the way a client does and lets the session tick; `press(input)` presses a button once; `lookAt(point)` gives the yaw and pitch that look at something; `state` and `player` are the server's own.
- `fakeTime()`: fake timers, so the session's tick, the party countdown and invites run on `vi.advanceTimersByTime` instead of the clock. `wait(seconds)` lets a session tick with nobody sending input.
- `mapFixture(seed)`: the fixed map's layout, collision world and nav grid, cached, for testing the directors (creatures, the Affliction, crates, the rite) on their own, with `start` (where players come in) and `open` (a roomy spot in the Parish Walk). `prey(id, position)`: a player standing somewhere for them to see.
- `FakeSocket.receive(message)` and `hangUp()`: the client sends something, or disconnects (`server/connection.test.ts`).

`server/testing/setup.ts` quiets the server's log for every test.

### Fixed-map fixtures

Tests always run on the fixed map ([fixed-map.md](fixed-map.md#tests)), so what they exercise is in the real rooms. Content no room has yet (a false wall, rubble, a web, a locked gate, a barred stair) is put in by the test: `SessionOptions.edit` is called with the layout and a copy of its pieces as the map is laid out, before anything is built from it, and the fixtures in `src/lib/shared/testing/maps.ts` stand things in the Parish Walk, a step apart down its length:

- `standTestWalls(layout, pieces)`: `false-1`, `rubble-1` and `web-1` side by side 8 m down from its entrance, and `web-2` beyond the first web.
- `standTestGate(layout)`: `test-gate`, a locked iron gate 14 m down.
- `standTestBarredStair(layout)`: `test-stair`, the door of a long stair down to the Gloaming's third level, 20 m down ([quests.md](quests.md#the-barred-stair)).
- `standWall(layout, pieces, { id, position, rotation?, kind? })` with `TEST_WALL`: one wall anywhere.

Pass one for a file with `useSessions({ edit: standTestWalls })`, or for one session in `open`'s options. `SessionOptions.awake` wakes the Gloaming, so its meter, omens and what the rite summons can be tried: the map calms him until rite sites ([#148](https://github.com/JoshuaBelden/undercroft/issues/148)).

## What to test

- **Determinism.** Same seed, same result: `Rng`, `fixedLayout`, `rollLootable`, and `stepPlayer` (the client predicts with it, so it must replay the same from the same inputs).
- **The map.** The fixed map's rooms as built: every passage joined at both ends, the doors, the way in and out, every lootable fitting where it stands, the nav grid (see [fixed-map.md](fixed-map.md#tests)).
- **Rules.** Inventory: stacking, weight limit, swaps, sealed crate slots, splitting and dropping keep counts right. Movement: steps, ledges, low ceilings, water, stamina, the lamp.
- **The expedition, end to end.** Through a real `Session`. `server/session.test.ts` covers what the session does itself: joining and leaving, input, dying and watching, extracting, achievements, admin commands, and a tick that throws. Each system is tested next to it in `server/systems/` ([session.md](session.md)): shooting and stabbing creatures (`creatures.test.ts`), dropping and picking up (`pack.test.ts`), opening crates, doors, chalk marks, going down and being revived (`sanity.test.ts`), banishing (`affliction.test.ts`) and the rite. Ropes and the map are in `server/ropes.test.ts` and `server/survey.test.ts`, with their stores.
- **Parties and friends.** `parties.test.ts` (readying, the countdown, descending together, dropping and coming back, kicking), `social.test.ts` (requests, invites, presence), `connection.test.ts` (hello, and every message routed).
- **Controller focus in a crate.** `src/lib/ui/crateFocus.test.ts`: where the focus goes after X sends an item out of a crate, with the server's answer worked out by the real inventory rules (it fits, the pack is full, part of a stack fits).
- **Sanitizers.** Everything that reads untrusted network input (`sanitizeFrame`, `sanitizeAction`, `sanitizeRef`, admin commands, marks) rejects or clamps junk.

- **The store.** The account and stash code (`src/lib/server/store/`) runs on LocalDb (`src/lib/server/localdb/`), the in-memory MongoDB-compatible store the desktop app saves in ([hosting.md](hosting.md#localdb)): `new LocalDb().asDb()` and `ensureIndexes`, then the real store calls (`accounts.test.ts`, `explorers.test.ts`). LocalDb throws on anything it doesn't implement, so a store change that needs a new operator shows up here. Add the operator to LocalDb with a test in `LocalDb.test.ts`.
- **Co-op guests and the tunnel.** `server/guests.test.ts` (who a guest is, the host's party, the vault and its timeout); `desktop/src/tunnel.test.ts` and `frames.test.ts` (the tunnel end to end over in-memory transports, and its compression).

Not unit tested: rendering (Three.js), audio, Svelte components, the stores' aggregations (only the admin app's stats use them) and the process wiring (the server's, the desktop app's). Those are play-tested.

## Writing one

- **Use the real content.** Import `ITEMS`, `MAP_PIECES`, `UNDER_PARISH` and the tuning in `src/lib/content/` instead of mocking them, so a content change that breaks a rule fails a test. Pick items by what they are rather than by name (`inventory.test.ts` `itemWhere`), so new and renamed items don't break tests.
- **Mock only the database.** The game server runs without MongoDB (every store call is skipped when `getDb()` is null), so most server tests need no mocks at all. Where the logic is in what the server does with the store's answers (friends, belongings, progress), replace the store module with `vi.mock` and an in-memory stand-in (`social.test.ts`, `storage.test.ts`), never the server code under test.
- **Seed everything.** Never `Math.random()` in a test: a failure must repeat. Put the seed in the assertion message (`expect(x, \`seed ${seed}\`)`) so it can be reproduced, for example with `pnpm dev:server` and the admin regenerate.
- **Test the documented behaviour.** If a test fails, check the docs and the code before changing either.
- **Reach into the server only to set up or look.** Tests may read a session's private parts with bracket access (`session['crates']`, `session['world']`) to find a crate or a wall, or to check the outcome; what they exercise goes through the public API (`addPlayer`, `receiveInput`, `inventory`, `mark`, `admin`) as a client would.
- **Keep it fast.** The whole suite runs in under a minute. Tests time out at 15 s (`testTimeout` in `vitest.config.ts`): a session test playing out seconds of an expedition can pass 5 s when the whole suite runs in parallel. A `Session` takes about half a second to build (the nav grid is the slow part): open one per test, not one per assertion, and use `mapFixture` for the directors.

## Testing new server logic

Most of it can be tested through a `Session` or directly, as it is. If a piece of logic is tangled up with process or socket wiring, move it into its own function first (as `server/connection.ts` was taken out of `server/index.ts`), test that, and leave the wiring around it.
