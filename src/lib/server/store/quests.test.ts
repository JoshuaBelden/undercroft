import type { Db } from 'mongodb';
import { beforeEach, describe, expect, it } from 'vitest';
import { newStack } from '../../shared/items/inventory.ts';
import { LocalDb } from '../localdb/LocalDb.ts';
import { upTo } from '../../shared/testing/quests.ts';
import { createAccount, ensureIndexes, explorerFor, type ExplorerDoc } from './accounts.ts';
import {
	adminSetFlag,
	adminSetQuest,
	advanceQuests,
	buyFromNpc,
	commitQuest,
	reportQuest,
	setQuests
} from './quests.ts';

/** Quests on the surface, on LocalDb (docs/dev/quests.md). */

let db: Db;
let explorer: ExplorerDoc;

beforeEach(async () => {
	db = new LocalDb().asDb();
	await ensureIndexes(db);
	const result = await createAccount(db, {
		email: 'q@x.co',
		password: 'longenough1',
		gamerTag: 'Quester'
	});
	if ('error' in result) throw new Error(result.error);
	explorer = await explorerFor(db, result.account._id);
});

const doc = async () =>
	(await db.collection<ExplorerDoc>('explorers').findOne({ _id: explorer._id }))!;

async function stash(...stacks: ReturnType<typeof newStack>[]): Promise<void> {
	const slots = [...stacks, ...new Array(30 - stacks.length).fill(null)];
	await db
		.collection<ExplorerDoc>('explorers')
		.updateOne({ _id: explorer._id }, { $set: { stash: slots } });
}

const STASH = (index: number) => ({ area: 'stash' as const, index });

describe('quests on the surface', () => {
	it('the first is reported for its chalk and coin once they have got into the Parish', async () => {
		expect(await reportQuest(db, explorer._id, 'fontaine')).toEqual({ error: 'notReady' });
		await advanceQuests(db, explorer._id, [{ kind: 'room', room: 'parish-walk' }]);
		const before = (await doc()).money;
		const result = await reportQuest(db, explorer._id, 'fontaine');
		expect('explorer' in result).toBe(true);
		const after = await doc();
		expect(after.money).toBe(before + 50);
		expect(after.stash.some((s) => s?.item === 'chalk')).toBe(true);
		expect(after.quests?.quests.fontaine.done).toBeDefined();
		expect(after.progression?.firsts).toContain('quest:fontaine');
		// Done is done.
		expect(await reportQuest(db, explorer._id, 'fontaine')).toEqual({ error: 'notReady' });
	});

	it('commits only what is wanted, uses it up, and never what was lent', async () => {
		await setQuests(db, explorer._id, upTo('by-candle'));
		await stash(newStack('candle', 3), newStack('rosary', 1), {
			...newStack('candle', 2),
			free: true
		});
		expect(await commitQuest(db, explorer._id, 'by-candle', STASH(1))).toEqual({
			error: 'unwanted'
		});
		expect(await commitQuest(db, explorer._id, 'by-candle', STASH(2))).toEqual({ error: 'lent' });
		expect('explorer' in (await commitQuest(db, explorer._id, 'by-candle', STASH(0)))).toBe(true);
		const after = await doc();
		expect(after.stash[0]).toBeNull();
		expect(after.quests?.quests['by-candle'].committed).toEqual({ candle: 3 });
		// Not ready: two candles and the crafting still wanted.
		expect(await reportQuest(db, explorer._id, 'by-candle')).toEqual({ error: 'notReady' });
	});

	it("won't commit to a locked quest, or while underground", async () => {
		await stash(newStack('candle', 1));
		expect(await commitQuest(db, explorer._id, 'by-candle', STASH(0))).toEqual({
			error: 'unwanted'
		});
		await setQuests(db, explorer._id, upTo('by-candle'));
		await db
			.collection<ExplorerDoc>('explorers')
			.updateOne({ _id: explorer._id }, { $set: { underground: 'run' } });
		expect(await commitQuest(db, explorer._id, 'by-candle', STASH(0))).toEqual({
			error: 'underground'
		});
	});

	it("Fontaine sells powder only once the Carters' Road is done", async () => {
		await db
			.collection<ExplorerDoc>('explorers')
			.updateOne({ _id: explorer._id }, { $set: { money: 500 } });
		expect(await buyFromNpc(db, explorer._id, 'fontaine', 'powder-flask')).toEqual({
			error: 'unsold'
		});
		await setQuests(db, explorer._id, upTo('carters-road'));
		expect(await buyFromNpc(db, explorer._id, 'fontaine', 'powder-flask')).toEqual({
			error: 'unsold'
		});
		await setQuests(db, explorer._id, upTo('what-they-took'));
		expect('explorer' in (await buyFromNpc(db, explorer._id, 'fontaine', 'powder-flask'))).toBe(
			true
		);
		expect((await doc()).money).toBe(380);
	});
});

describe('admin', () => {
	it('sets a quest done, met or open, and flags on and off', async () => {
		await adminSetQuest(db, explorer._id, 'fontaine', 'done');
		await adminSetQuest(db, explorer._id, 'lenoirs-tomb', 'done');
		await adminSetQuest(db, explorer._id, 'by-candle', 'met');
		expect('explorer' in (await reportQuest(db, explorer._id, 'by-candle'))).toBe(true);
		await adminSetQuest(db, explorer._id, 'by-candle', 'open');
		expect((await doc()).quests?.quests['by-candle']).toBeUndefined();
		await adminSetFlag(db, explorer._id, 'quest.bone-chute', true);
		expect((await doc()).quests?.flags).toEqual(['quest.bone-chute']);
		await adminSetFlag(db, explorer._id, 'quest.bone-chute', false);
		expect((await doc()).quests?.flags).toEqual([]);
		expect(await adminSetQuest(db, explorer._id, 'nope', 'done')).toBe(false);
	});
});
