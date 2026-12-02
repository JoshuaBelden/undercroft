import type { Db } from 'mongodb';
import {
	ECONOMY,
	forSale,
	openTiers,
	saleTotal,
	sellPrice,
	type StoreTier
} from '../../content/economy.ts';
import { ITEMS, SLOTS } from '../../content/items.ts';
import {
	addToSlots,
	emptyInventory,
	emptySlots,
	newStack,
	sanitizeRef,
	takeStack
} from '../../shared/items/inventory.ts';
import { levelOf, progressionOf } from '../../shared/progression/progression.ts';
import type { ExplorerDoc } from './accounts.ts';
import { changeExplorer, type ExplorerError } from './explorers.ts';

/**
 * The shop, and the ledger every change of money or belongings is written to. Prices come from
 * `src/lib/content/economy.ts`; the client never names a price. See docs/dev/economy.md.
 */

/** One line of the economy log. */
export interface LedgerDoc {
	explorer: string;
	at: Date;
	/** What happened: a purchase, a sale, something thrown away, an admin grant or reset. */
	kind:
		| 'buy'
		| 'sell'
		| 'discard'
		| 'grant'
		| 'reset'
		| 'craft'
		| 'repair'
		| 'salvage'
		| 'respec'
		| 'quest';
	item?: string;
	count?: number;
	/** Money gained (negative: spent). */
	money: number;
	/** Money afterwards. */
	balance: number;
}

type Result = Promise<{ explorer: ExplorerDoc } | { error: ExplorerError }>;

export async function log(db: Db, entry: Omit<LedgerDoc, 'at'>): Promise<void> {
	await db.collection<LedgerDoc>('ledger').insertOne({ ...entry, at: new Date() });
}

/** Put `count` of an item in the stash (firearms empty). False, with nothing added, if they don't all fit. */
function stock(explorer: ExplorerDoc, item: string, count: number): boolean {
	const stash = explorer.stash.map((stack) => (stack ? { ...stack } : null));
	if (addToSlots(stash, newStack(item, count)) > 0) return false;
	explorer.stash = stash;
	return true;
}

/** Buy `lots` lots of a shop item into the stash. */
export async function buy(db: Db, explorerId: string, item: unknown, lots: unknown): Result {
	const entry = forSale(await tiersOf(db, explorerId)).find((e) => e.item === item);
	const wanted = typeof lots === 'number' && Number.isInteger(lots) ? lots : 1;
	if (!entry || !ITEMS[entry.item] || wanted < 1 || wanted > 99) return { error: 'unsold' };
	const cost = entry.price * wanted;
	const result = await changeExplorer(db, explorerId, (explorer) => {
		if (explorer.money < cost) return 'money';
		explorer.money -= cost;
		return stock(explorer, entry.item, entry.lot * wanted) ? null : 'stashFull';
	});
	if ('explorer' in result) {
		await log(db, {
			explorer: explorerId,
			kind: 'buy',
			item: entry.item,
			count: entry.lot * wanted,
			money: -cost,
			balance: result.explorer.money
		});
	}
	return result;
}

/** Sell up to `count` from a slot (`from`: a SlotRef in the stash or the loadout). */
export async function sell(db: Db, explorerId: string, from: unknown, count: unknown): Result {
	const at = sanitizeRef(from, true);
	const wanted = typeof count === 'number' && Number.isFinite(count) ? Math.floor(count) : 1;
	let sold = { item: '', count: 0, money: 0 };
	const result = await changeExplorer(db, explorerId, (explorer) => {
		if (!at || wanted < 1) return 'missing';
		const stack = takeStack({ inventory: explorer.loadout, stash: explorer.stash }, at, wanted);
		if (!stack) return 'missing';
		const each = sellPrice(stack.item, stack);
		if (each <= 0) return 'worthless';
		// A whole stack at once, rounded up: nails are worth a tenth each, one or ten a coin.
		const total = saleTotal(each, stack.count);
		if (total <= 0) return 'worthless';
		explorer.money += total;
		sold = { item: stack.item, count: stack.count, money: total };
		return null;
	});
	if ('explorer' in result) {
		await trust(db, explorerId, sold.money);
		await log(db, { explorer: explorerId, kind: 'sell', ...sold, balance: result.explorer.money });
	}
	return result;
}

/** What was sold adds to the merchant's trust. */
async function trust(db: Db, explorerId: string, money: number): Promise<void> {
	if (money <= 0) return;
	await db
		.collection<ExplorerDoc>('explorers')
		.updateOne({ _id: explorerId }, { $inc: { sold: money } });
}

/** The store tiers open to an explorer: by their level, and the Afflictions they resolved. */
export async function tiersOf(db: Db, explorerId: string): Promise<StoreTier[]> {
	const explorer = await db.collection<ExplorerDoc>('explorers').findOne({ _id: explorerId });
	const resolved = await db
		.collection<{ player: string; affliction: string; resolved?: boolean }>('progress')
		.find({ player: explorerId, resolved: true })
		.toArray();
	return openTiers(
		levelOf(progressionOf(explorer?.progression).xp),
		resolved.map((doc) => doc.affliction)
	);
}

/** Sell every stack of treasure in the stash (not the loadout), one ledger line per item. */
export async function sellTreasure(db: Db, explorerId: string): Result {
	let sold: { item: string; count: number; money: number }[] = [];
	const result = await changeExplorer(db, explorerId, (explorer) => {
		sold = [];
		explorer.stash = explorer.stash.map((stack) => {
			if (!stack || !ITEMS[stack.item]?.treasure) return stack;
			const each = sellPrice(stack.item, stack);
			if (each <= 0) return stack;
			const line = sold.find((entry) => entry.item === stack.item);
			if (line) {
				line.count += stack.count;
				line.money += saleTotal(each, stack.count);
			} else {
				sold.push({ item: stack.item, count: stack.count, money: saleTotal(each, stack.count) });
			}
			return null;
		});
		if (sold.length === 0) return 'missing';
		explorer.money += sold.reduce((sum, entry) => sum + entry.money, 0);
		return null;
	});
	if ('explorer' in result) {
		let balance = result.explorer.money - sold.reduce((sum, entry) => sum + entry.money, 0);
		for (const entry of sold) {
			balance += entry.money;
			await log(db, { explorer: explorerId, kind: 'sell', ...entry, balance });
		}
		await trust(
			db,
			explorerId,
			sold.reduce((sum, entry) => sum + entry.money, 0)
		);
	}
	return result;
}

/** Admin: give money, or an item into the stash. */
export async function grant(
	db: Db,
	explorerId: string,
	what: { money?: unknown; item?: unknown; count?: unknown }
): Result {
	const amount = typeof what.money === 'number' && Number.isFinite(what.money) ? what.money : 0;
	const item = typeof what.item === 'string' && ITEMS[what.item] ? what.item : null;
	const count =
		typeof what.count === 'number' && Number.isFinite(what.count)
			? Math.max(1, Math.min(99, Math.floor(what.count)))
			: 1;
	if (amount === 0 && !item) return { error: 'missing' };
	const result = await changeExplorer(db, explorerId, (explorer) => {
		explorer.money = Math.max(0, Math.round(explorer.money + amount));
		return !item || stock(explorer, item, count) ? null : 'stashFull';
	});
	if ('explorer' in result) {
		await log(db, {
			explorer: explorerId,
			kind: 'grant',
			...(item ? { item, count } : {}),
			money: amount,
			balance: result.explorer.money
		});
	}
	return result;
}

/** Admin: back to a new explorer: no money, nothing owned, nothing learned. */
export async function resetExplorer(db: Db, explorerId: string): Result {
	const result = await changeExplorer(db, explorerId, (explorer) => {
		explorer.money = ECONOMY.startingMoney;
		explorer.stash = emptySlots(SLOTS.stash);
		explorer.loadout = emptyInventory();
		return null;
	});
	if ('explorer' in result) {
		// As if they had just signed up: nothing discovered, no trust, no Affliction progress.
		// Their chalk wheel is a preference.
		await db
			.collection<ExplorerDoc>('explorers')
			.updateOne(
				{ _id: explorerId },
				{ $set: { discovered: {}, fresh: [], sold: 0 }, $unset: { progression: '' } }
			);
		await db.collection('progress').deleteMany({ player: explorerId });
		await log(db, {
			explorer: explorerId,
			kind: 'reset',
			money: ECONOMY.startingMoney,
			balance: ECONOMY.startingMoney
		});
	}
	return result;
}
