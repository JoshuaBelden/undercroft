# The surface: stash, loadout and what you keep

Between expeditions an explorer owns a **stash** (kept on the surface) and a **loadout** (what goes down next). A new explorer has neither, and no money. What you carry out you keep; what you take down and don't bring back is gone.

## Files

| File                                | What                                                           |
| ----------------------------------- | -------------------------------------------------------------- |
| `src/lib/server/store/explorers.ts` | Stash and loadout rules in MongoDB; descent and return         |
| `src/routes/api/explorer/loadout/`  | Hub endpoint: rearrange the stash and the loadout              |
| `server/belongings.ts`              | Game server: take the loadout at descent, give back at the end |
| `src/lib/ui/Outfit.svelte`          | Stash and loadout (the dashboard's Loadout page)               |
| `src/lib/shared/items/inventory.ts` | The slot rules, shared with the game server                    |
| `src/lib/content/economy.ts`        | Shop stock and prices, sell-back rate, the currency's name     |
| `src/lib/content/lootables.ts`      | Every lootable's table and rarity counts, the budget per level |
| `src/lib/content/loot.ts`           | Loot tables: what crates hold, by rarity and depth             |
| `src/lib/shared/items/loot.ts`      | Rolling a crate's contents and loose loot from the tables      |
| `src/lib/server/store/shop.ts`      | Buying, selling, admin grants, the ledger                      |
| `src/routes/api/shop/`              | Shop endpoint                                                  |
| `src/routes/api/admin/`             | Dev-mode account tools                                         |
| `src/lib/ui/Shop.svelte`            | The shop (the dashboard's Store page): buying only             |
| `src/lib/ui/ItemFilters.svelte`     | The round category filters and the sort beside stash and store |
| `src/routes/(hub)/`                 | The dashboard: its layout and one page per tab                 |
| `src/lib/account/account.svelte.ts` | Client: `session.account.explorer`, `changeLoadout`            |

The explorer document is described in [accounts.md](accounts.md).

## The dashboard

Signing in lands on the dashboard. It is the `(hub)` route group: `+layout.svelte` draws the frame and each tab is its own page.

- **Frame:** the tabs (Expedition, Explorer, Contacts, Afflictions, Workshop, Library) top-left, then money and the gamer tag top-right. The gamer tag opens a menu (`AccountMenu.svelte`): the Account screen (`/account`, see [accounts.md](accounts.md#the-account-screen)) and Sign out. Settings (a gear), Social (a pill with a speech bubble and the number of requests and invites waiting) and Help (a question mark) sit bottom-right. Social is a link to the Social page, as is the `toggleSocial` action (O). The gear is a link to the `/settings` page, which is outside the group and so replaces the frame (see [systems.md](systems.md#settings)); Help opens as an overlay. The `toggleHelp` action does the same as its button. `toggleSettings` (Escape) backs out one step: it closes Help if it is open, otherwise returns to the Expedition page, and only from the Expedition page opens `/settings`. Bottom left, beside What's new and Credits, the Loadout pill goes to the Loadout page, showing its key (`inventory`, Tab) or, on a controller, View. These go through an `InputMap` limited to those four actions, so the pages keep every other key; Tab in a text field stays the field's.
- **Page width:** the frame gives each page the whole window under the bar, less 50px of padding on each side (none on narrow screens). A page that wants the centred 900px column wraps itself in the global `.page-column` class (`src/app.css`); the pages there are now are all full-width (Expedition, Loadout, Store, Afflictions) and lay themselves out.
- **Expedition** (`/`, the default): the lobby. Everyone in the party standing about in their looks (`PartyLineup`), and the launch panel in the lower right: the Affliction the host chose, and Launch Expedition (see [expedition.md](expedition.md#parties)).
- **Loadout** (`/loadout`): `Outfit`.
- **Afflictions** (`/afflictions`): `Afflictions` (see [rite.md](rite.md)).
- **Social** (`/social`): `Social`: the party, friends and finding players (see [social.md](social.md)). It has no tab: the Social button in the frame is the link to it.
- **Store** (`/store`): `Shop`. It has no tab: the money in the frame is the link to it.

`/play` is the game and nothing else: the browser is sent there when an expedition starts, and back to the surface when it is over: the Loadout page for whoever came out with what they carried, the dashboard otherwise (see [expedition.md](expedition.md)). The party lives on the game server connection, which every page shares, so moving between dashboard pages keeps it.

Links inside the group use route ids with `resolve` (`resolve('/(hub)/loadout')`), and the current tab is found from `page.route.id`: `resolve` returns relative paths during server rendering, so comparing it with the URL does not work.

## Stash and loadout

- **Stash:** a list of slots, each an `ItemStack` or null. A new explorer has `SLOTS.stash` (30); the array's length is the number of slots, so more can be added later by making it longer. Stacks follow the item's `maxStack`.
- **Loadout:** an `Inventory`, exactly what a player carries underground (equipment, backpack, quick-use slots). It follows the same slot and weight rules, through the same functions in `src/lib/shared/items/inventory.ts`, so a loadout can never be more than you could carry. See [items.md](items.md#inventory).

### The Loadout page

`Outfit` fills the page with two rounded, see-through panels. STASH on the left is as wide as its slots: a column of round filter buttons (`ItemFilters`: all, weapons, ammunition, defense, quick use, gear, materials, treasure, quest items, other) and the slots, 5 across, in a container that scrolls. A filter shows the stacks of that category first and then the empty slots, so there is still somewhere to drop things. LOADOUT takes the rest of the width and is a `LoadoutPanel`, with the weight of it (`CarriedWeight`) beside the title. The two are always side by side: in a narrower window the slots shrink (`--slot-size`, set on the page and read by `Slot`).

Everything is drag and drop; the one button is **Sell all treasure** under the stash (below). Slots are `ItemSlot`s on one `ItemBoard` (see [systems.md](systems.md#item-slots)):

- drag a stack onto a slot: it moves, joins a stack of the same item, or swaps places;
- shift-click: stash to loadout (where it belongs) and back;
- right-click: Inspect (every figure about it, see [items.md](items.md#inspect)), Equip or Unequip, Split, Sell with the price ("Sell ＄5", or "Sell ＄5 each" for a stack; choosing it sells) and Drop. Split and selling more than one ask how many in a `QuantityDialog`; Drop is confirmed, because on the surface the thing is gone for good;
- hover or focus: the tooltip.

A change plays `inventory.drop` (`slot-drop.mp3`); a sale plays `shop.sell` (`sfx_sell.mp3`) and throwing something away plays `item.drop` (`sfx_drop_item.mp3`, also heard when something is dropped on the floor underground).

**Sell all treasure**, under the stash, shows what the stash's treasure would fetch and asks first (`Dialog`). It posts `{ action: 'sellTreasure' }` to `/api/shop`: `sellTreasure` in `shop.ts` sells every stash stack whose item is `treasure: true` (never the loadout), writing one ledger line per item. It is disabled with no treasure, underground, or once ready.

Moves show at once. `Outfit` runs the request through `applyAction` on a copy of the stash and loadout, shows the result, and then sends it; requests go one at a time, in order, and when the last answer is in, the server's `AccountView` replaces what was shown. A move the rules refuse is refused on the spot, without a request. If the server refuses one, the account is read again. Selling is not predicted (the purse is the server's to say).

### The endpoint

`POST /api/explorer/loadout` takes an `InventoryAction`, the same requests the pack screen sends underground, with stash slots allowed. It returns the `AccountView` afterwards:

- `{ kind: 'move', from, to, count? }`: one slot onto another.
- `{ kind: 'quick', from }`: shift-click.
- `{ kind: 'equip', from }`: into the weapon, defense or quick-use slot it belongs in.
- `{ kind: 'split', from, count }`.
- `{ kind: 'drop', from, count }`: thrown away. Written to the ledger as `discard`.

`arrange` (`explorers.ts`) runs it with `applyAction`. A refusal is `noRoom` (not allowed there, or nowhere to put it) or `heavy` (past `CARRY.max`).

Every hub change goes through `changeExplorer`, which refuses while the explorer is underground or `ready` (ready to descend with their party: the game server sets it when they confirm their loadout and clears it when they cancel, leave, drop or descend, `lockKit` in `server/belongings.ts`) and only writes if the money, stash and loadout are as they were when it read them.

Explorers from before slots (a stash list; a loadout of quick slots, pack and pockets) are converted the first time they are read (`upgrade` in `accounts.ts`, marked by `layout`): everything they own goes into the stash, which gets extra rows if it needs them, and the loadout starts empty.

## Descent and return

The game server is the only writer while an explorer is underground.

### Free loadout

Any explorer can go down with `FREE_LOADOUT` (`src/lib/content/economy.ts`: a crowbar, a padded coat and 3 bandages, each with its slot). Use free loadout beside Confirm loadout (held Y), shown whatever is in the loadout, first calls `POST /api/explorer/loadout/free` (`useFreeLoadout`): everything in the loadout goes into the stash and `freeLoadout()` takes its place, in one change. Stacks already `free` (the kit from last time) are given back, not stashed, so it never piles up. If the stash can't take it all, nothing changes (`backpackFirst`) and the page raises an alert: "Empty your backpack first to use the free loadout". Then it sends `{ type: 'ready', ready: true, free: true }`, which locks the loadout like Confirm. `Member.free` holds it until unready, and `takeLoadout(db, explorer, session, free)` takes the loadout down as usual (a co-op guest, or a loadout emptied some other way, still gets `freeLoadout()` there if it is empty). Every stack of it is `free`: `sellPrice` is `ECONOMY.freeSell` (1 coin) each, 0 once broken, `salvageOf` is nothing, and it never merges with a bought or found stack (`sameKind`). Farming it is possible but slow: an early boost that isn't worth the time later. A co-op guest (their own save) takes their own loadout.

1. **Descent** (`Parties.begin`, `takeKit`): `takeLoadout` empties the loadout and sets `underground` to the session id, in one update. The inventory it returns is what `Session.addPlayer` gives the player. Fetching takes a moment, so a member who left meanwhile gets their kit straight back.
2. **Underground:** the hub refuses changes (`underground`), and `ExplorerView.underground` is true.
3. **Return** (`SessionHooks.onPlayerLeft(owner, carried)`, `giveBack`, `returnFromExpedition`):
   - **Got out** (`extracted`, `banished`): `carried` is the player's inventory. All of it becomes the loadout, arranged as it was: the kit is ready for next time, and what was found stays in the backpack. The player lands on the Loadout page to put it in the stash or sell it.
   - **Didn't** (died, dropped for good, left the party while underground): `carried` is null. Nothing comes back: it is lying in the catacombs. The loadout was already emptied at descent.
   - Either way `underground` is cleared.

The `extracted` and `banished` messages carry `carried` (stacks) for the results screen; `died` means everything was lost.

When the game server starts, `releaseAll` clears every `underground` marker: nobody can be underground yet, and a crash would otherwise lock those explorers out of the hub. What they had taken down is gone.

## Loot

Loot is what explorers carry out to sell: items with `kind: 'loot'`, a `value`, a weight and a stack size, so that carrying it is a choice (coins stack to 20 and weigh nothing; a chalice takes a slot and weighs 1.8 kg). All of it is `treasure: true`: good for nothing but its value, so it is listed under the Treasure filter (not Other), its tooltip says Treasure, and its slot has a small diamond in the bottom-left corner (weapons and defense show their filter icons there too). None has a model yet: on the floor they are boxes from `placeholder`.

### Rarity

Every item has a rarity (`ItemDef.rarity`, `rarityOf(item)`): `common` (when left out), `uncommon`, `rare`, `epic` or `legendary`. `RARITIES` lists them commonest first with their names. A slot holding something shows its rarity as a 2px left and bottom edge (none for common, then grey, green, blue, yellow: the `--rarity-*` colours in `src/app.css`), and the tooltip names it under the item's name. See [systems.md](systems.md#slots). Quest items show a purple edge instead (see [items.md](items.md#quest-items)).

| Rarity    | Loot                    |
| --------- | ----------------------- |
| Common    | Old coins, bone rosary  |
| Uncommon  | Gold tooth, signet ring |
| Rare      | Silver candlestick      |
| Epic      | Chalice                 |
| Legendary | Reliquary (id `relic`)  |

### Tables

All of it is data, in `src/lib/content/lootables.ts`: each kind of lootable (crate, corpse, trunk, niche, sarcophagus...) has its own table and its own rarity counts for each level of the map. See [lootables.md](lootables.md#what-they-hold). There is no editor: change the file.

- `loot` on each lootable: what it can hold, each with a `count` range (how many come together) and a `weight` near the start and at the far end of its level. The crate's is the mixed table (supplies, rounds, treasure); others are themed (burial goods in niches and sarcophagi, materials in tool chests, ammunition on the dead).
- `rarity` on each lootable, by level: how many things of each rarity it holds, as a fewest and a most, each one above the fewest there with a `chance` that runs from near the start to the far end. A crate holds 1 to 4 common and 0 to 2 uncommon things on the first two levels, and on the third 0 or 1 rare, epic and legendary too: a couple of rares a map, an epic in about half of maps, a legendary in about one in five. A lootable knows its level (`CratePlacement.tier`, from its piece).
- `LOOT_BUDGET`: the most treasure each level holds, all of it together; what rolls past it is taken out again.
- `LOOSE_LOOT` (`src/lib/content/loot.ts`): the little that lies on the floor.

**Depth** is one number from 0 to 1. For a lootable, it is how far into its own level it stands: its distance along the floor from the start (`gridDistances`, through the doors), from the level's nearest lootable (0) to its farthest (1). For loose loot, it is the distance divided by the farthest reachable point's. Every weight and chance slides between its two values by it.

`rollLootable(def, tier, depth, rng, sealed)` (`src/lib/shared/items/loot.ts`) fills one:

1. Roll how many of each rarity, from its counts for its level (better ones when it is sealed).
2. If both an epic and a legendary came up, drop one of them (a coin toss). With a `prize` (a trunk, an alcove), add an epic or legendary if it rolled neither.
3. For each, draw an item of that rarity from its table by weight (only items in the game: lines for ones still to come are skipped). What is drawn leaves the pool, so it never holds the same thing twice (if a rarity runs out of things, it gets fewer).
4. If that is more than its slots, leave out the commonest.
5. Lay them out from the first slot, commonest first, so the best is revealed last.

Then `trimToBudget` keeps each level within `LOOT_BUDGET`. It is all seeded by the map seed, so a seed gives the same lootables with the same things in them.

### Where it is

- **Lootables** hold most of it: crates, the dead, trunks, niches and the rest. See [lootables.md](lootables.md) and [items.md](items.md#loot-crates).
- **Loose:** `WorldItems.scatterLoot` (`server/items.ts`), seeded by the map seed, driven by `LOOSE_LOOT`: about `perCell` per map cell, on standing dry nav points by walls, none within `minDistance` of the start, `spacing` apart. A spot is used with probability (its depth) to the power `depthBias`, so most of it lies far in. Each is one draw from the crate's table, of the rarities in `LOOSE_LOOT.rarities` (common and uncommon).

### Carrying it

- **Carrying:** loot is in the `other` category, so it only goes in the backpack.
- **The meter:** loot carried hastens the Affliction. Each tick the meter gains `meter.perLoot` × the value all players carry between them (`lootValue`) × the tick length. See [affliction.md](affliction.md).
- **Coming back:** loot stays in the loadout's backpack (see above); the player moves it to the stash or sells it.

To add a loot item, add an `ItemDef` with `kind: 'loot'`, a `value`, a `rarity` and `treasure: true`, and lines for it in the tables of the lootables it is found in (if they already name it, take it out of `PENDING_ITEMS`). A rarity with nothing in a lootable's table simply never turns up in it.

## Money and the shop

An explorer's `money` is a whole number of coin. It only changes on the server. A new explorer, and one the admin resets, starts with `ECONOMY.startingMoney` (100).

Everything to tune is in `src/lib/content/economy.ts`:

- **Prices are on the items.** Every item that has a price has `price` on its `ItemDef` (`src/lib/content/items.ts`): what one is worth new, whether the store sells it or not. The store, selling back and (with the Workshop) repairs all work from it.
- `SHOP`: what is sold, in order. Each entry is made by `ware(item, lot)`: the item, its `lot` (how many you get at once: rounds come six or four at a time) and its `price`, the item's `price` times the lot. An item the store sells without a `price` throws when the module loads. Firearms are sold empty.
- `ECONOMY.sellBack`: the fraction of its `price` that something sells back for (per unit, rounded down).
- `sellPrice(item, stack?)`: loot sells for its `value`; anything else for the sell-back of its `price`, or nothing (it can't be sold). Given the stack, a worn thing sells for what is left of it (its condition, see [items.md](items.md#durability)), and a broken one for nothing. It can be a fraction (nails are a tenth each), but nothing sells for one: what a sale pays is `saleTotal(each, count)`, whole coin rounded up (one nail a coin, ten a coin, eleven two), and `stackSale(stack)` is a whole stack's. Every caller that has the stack passes it: the store's sell, the treasure sale, the menu's Sell dialog, the tooltip's Sells for (the whole stack), the expedition result and the stash's worth.
- `ECONOMY.currency`: what money is called.

Loot values are on the items (`value` in `src/lib/content/items.ts`), and how much loot there is to find is each lootable's `rarity` and `LOOT_BUDGET` (`src/lib/content/lootables.ts`), `CRATES.fill` and `LOOSE_LOOT` (`src/lib/content/loot.ts`).

`POST /api/shop` returns the `AccountView` afterwards:

- `{ action: 'buy', item, lots }`: charges `price × lots` and puts `lot × lots` in the stash. Refused if you can't afford it, the shop doesn't sell it, or it won't all fit in the stash (`stashFull`).
- `{ action: 'sell', from, count }`: sells up to `count` from a slot. `from` is a `SlotRef` in the stash or the loadout. Selling is done from the Loadout page's menu; the Store page only buys.

The client only says what to buy or sell. Prices are looked up on the server, and the Store page shows the same table. It writes every amount with the coin sign (`COIN_SIGN`, ＄), as in the top bar: on each ware's slot, the price, the total and the purse. Like every hub change it is refused while underground or ready to descend.

### Store tiers

Every `SHOP` line has a `tier`: `start`, `trusted` and `valued` (by level), and `absalom` (binding Absalom). `forSale(tiers)` is what can be bought. `openTiers(level, resolved)` says which are open: the explorer's level (`levelOf` their experience: docs/dev/progression.md) against `STORE_TIERS` (Trusted at level 3, Valued at level 8), and the Afflictions they resolved (Absalom). The account view carries `tiers`; the store shows only what is open, and `buy` refuses the rest. What they have sold is still counted (`ExplorerDoc.sold`, admin **Trust (coin sold)**), though it opens nothing now. What is never sold (the knife, the hatchet, the crossbow, snares...) has a price all the same, its worth. Fontaine sells the makings the store doesn't ([quests.md](quests.md#fontaines-stock)).

### The Store page

`Shop` is for buying only. It draws one panel in the same style as the stash, titled STORE: the `ItemFilters` column and a grid of `SHOP` entries, `SLOTS.stashColumns` across. Each entry is a `Slot` in a button, with the lot size as the count and the price as the small print in the corner. A filter shows only the entries of that category (`matchesFilter`), and the sort button below the filters orders them (`sortItems`, by price for value; see systems.md).

Hovering or focusing an entry (a controller moving onto it focuses it) shows the same `ItemTooltip` as the Loadout page, beside its slot, with `forSale` set so it shows `itemStats(stack, true)`. The store's slots aren't `ItemSlot`s on an `ItemBoard` (nothing is dragged), so `Shop` tracks the pointed entry itself. The tooltip is hidden for the entry whose details panel is open, and when a filter hides the entry.

Clicking an entry slides a light panel in from the right edge of the window, from the bottom of the dashboard's bar down (the frame measures the bar and sets `--hub-bar` for this) (clicking it again, the close button or Escape takes it away; Escape is caught in the capture phase so the dashboard does not open Settings). It shows the picture, name, category, flavor and `itemStats(stack, true)`: the `forSale` form leaves out what only applies to a stack you own (rounds loaded, how full the stack is, what it sells for). Its footer has the total, what you have, a quantity (in lots, 1 to 99, the server's limit) and Purchase, which sends `buy`, plays `shop.buy` and closes the panel (a refused purchase leaves it open). Purchase is disabled while underground or when the total is more than you have; a refusal from the server (no room in the stash) is shown above it.

### The ledger

Every purchase, sale, grant and reset, and everything thrown away, writes a line to the `ledger` collection: `explorer`, `at`, `kind` (`buy`, `sell`, `discard`, `grant`, `reset`, `craft`, `repair`, `salvage`, `respec`: every skill point back for coin, see [progression.md](progression.md#spending)), `item`, `count`, `money` (the change) and `balance` (afterwards). It is the economy log: read it with any MongoDB client.

### Admin

`POST /api/admin` exists only in dev mode (`devMode` in `src/lib/dev.ts`); in a player build it is a 404. The admin panel's "Account" section uses it:

- `grantMoney { amount }` and `grantItem { item, count }`: to your own explorer's purse or stash (refused if the stash has no room for all of it).
- `resetExplorer`: your own explorer back to nothing: no money, empty stash and loadout, rite progress forgotten.
- `resetPassword { email, password }`: set a new password for any account (there is no password recovery email). Not in the panel: call the endpoint.

## Testing

A new explorer has nothing. In dev mode, the admin panel's Account section (F10) grants money and items to the stash, which only works while the explorer is on the surface; underground, the Items section's item catalogue puts things straight into your slots ([items.md](items.md#admin)). Dying needs no salts: set sanity to 0 and wait out the bleed-out.
