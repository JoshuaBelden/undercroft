import { describe, expect, it } from 'vitest';
import { MIDDLE, QUESTS } from '../../content/quests.ts';
import { upTo } from '../testing/quests.ts';
import {
	advance,
	briefs,
	canComplete,
	research,
	commit,
	emptyRecord,
	includedRooms,
	isOpen,
	learnedRecipes,
	openQuests,
	openTasks,
	report,
	status,
	test as holds,
	trackedQuest
} from './engine.ts';
import type { QuestDef, QuestEvent, QuestRecord } from './types.ts';

function apply(record: QuestRecord, ...events: QuestEvent[]): QuestRecord {
	for (const event of events) record = advance(record, event) ?? record;
	return record;
}

/** A record with `quests` reported done, in order, a second apart. */
function doneWith(...quests: string[]): QuestRecord {
	const record = emptyRecord();
	quests.forEach((id, i) => {
		record.quests[id] = { counts: [], committed: {}, done: 1000 + i };
	});
	return record;
}

describe('quest order', () => {
	it('opens them one at a time, in order', () => {
		expect(openQuests(emptyRecord()).map((q) => q.id)).toEqual(['fontaine']);
		const order = ['fontaine', ...MIDDLE, 'last-procession'];
		order.slice(1).forEach((id, i) => {
			const before = doneWith(...order.slice(0, i + 1));
			expect(openQuests(before).map((q) => q.id)).toEqual([id]);
		});
		expect(isOpen(doneWith('fontaine', ...MIDDLE.slice(0, -1)), 'last-procession')).toBe(false);
	});

	it('opens several together when they ask for the same thing', () => {
		// Fontaine's middle eight as if each needed only the first: all open at once.
		const together: Record<string, QuestDef> = Object.fromEntries(
			Object.entries(QUESTS).map(([id, def]) => [
				id,
				MIDDLE.includes(id) ? { ...def, requires: { kind: 'done', quest: 'fontaine' } } : def
			])
		);
		const record = doneWith('fontaine');
		expect(openQuests(record, undefined, together).map((q) => q.id)).toEqual(MIDDLE);
		const event: QuestEvent = { kind: 'task', task: 'carters-bell' };
		const moved = advance(record, event, undefined, together)!;
		expect(moved.quests['carters-road'].counts).toEqual([0, 1, 0, 0]);
	});

	it('never shows a locked quest', () => {
		expect(status(emptyRecord(), 'lenoirs-tomb')).toBeNull();
		expect(briefs(emptyRecord()).map((b) => b.id)).toEqual(['fontaine']);
	});
});

describe('advancing', () => {
	it('counts matching events for open quests only, up to the count', () => {
		let record = upTo('lenoirs-tomb');
		for (let i = 0; i < 10; i++) record = apply(record, { kind: 'loot', affliction: 'absalom' });
		expect(record.quests['lenoirs-tomb'].counts).toEqual([0, 6]);
		// Its search asks for no Affliction: loot anywhere counts.
		expect(
			advance(upTo('lenoirs-tomb'), { kind: 'loot', affliction: 'elsewhere' })!.quests[
				'lenoirs-tomb'
			].counts
		).toEqual([0, 1]);
		// A locked quest doesn't count.
		expect(
			advance(emptyRecord(), { kind: 'kill', creature: 'witch', affliction: 'absalom' })
		).toBeNull();
	});

	it('reaching a depth counts any objective at or above it, in any Affliction', () => {
		const deep: QuestEvent = { kind: 'reach', affliction: 'absalom', level: 3 };
		expect(apply(upTo('carters-road'), deep).quests['carters-road'].counts).toEqual([1, 0, 0, 0]);
		const shallow: QuestEvent = { kind: 'reach', affliction: 'none', level: 2 };
		expect(advance(upTo('carters-road'), shallow)).toBeNull();
	});

	it('the same event moves everyone in a party on (objectives are shared)', () => {
		const a = upTo('carters-road');
		const b = upTo('carters-road');
		const event: QuestEvent = { kind: 'task', task: 'carters-bell' };
		expect(advance(a, event)!.quests['carters-road'].counts).toEqual([0, 1, 0, 0]);
		expect(advance(b, event)!.quests['carters-road'].counts).toEqual([0, 1, 0, 0]);
	});

	it('a flag event sets its flag once', () => {
		const once = advance(emptyRecord(), { kind: 'flag', flag: 'absalom.level-3-open' })!;
		expect(once.flags).toEqual(['absalom.level-3-open']);
		expect(advance(once, { kind: 'flag', flag: 'absalom.level-3-open' })).toBeNull();
		expect(holds({ kind: 'flag', flag: 'absalom.level-3-open' }, once)).toBe(true);
	});
});

describe('complete but for committing', () => {
	it('is objectives met and what is still wanted in hand', () => {
		const def = QUESTS['walls-of-bone'];
		const rubbed = apply(upTo('walls-of-bone'), { kind: 'task', task: 'oath-rubbing' });
		const rubbings = (n: number) => (item: string) => (item === 'oath-rubbing' ? n : 0);
		expect(canComplete(upTo('walls-of-bone'), def, rubbings(1))).toBe(false);
		expect(canComplete(rubbed, def, rubbings(0))).toBe(false);
		expect(canComplete(rubbed, def, rubbings(1))).toBe(true);
		expect(
			canComplete(commit(rubbed, 'walls-of-bone', 'oath-rubbing', 1).record, def, rubbings(0))
		).toBe(true);
	});
});

describe('committing and reporting', () => {
	it('takes only what is still wanted, and readies the quest once objectives are met', () => {
		let record = upTo('by-candle');
		const first = commit(record, 'by-candle', 'candle', 3);
		expect(first.taken).toBe(3);
		const second = commit(first.record, 'by-candle', 'candle', 9);
		expect(second.taken).toBe(2);
		expect(commit(second.record, 'by-candle', 'candle', 1).taken).toBe(0);
		expect(commit(record, 'by-candle', 'chalk', 1).taken).toBe(0);
		record = second.record;
		expect(status(record, 'by-candle')).toBe('open');
		for (let i = 0; i < 5; i++) record = apply(record, { kind: 'craft', recipe: 'candle' });
		expect(status(record, 'by-candle')).toBe('ready');
		const reported = report(record, 'by-candle', 5000)!;
		expect(status(reported, 'by-candle')).toBe('done');
		expect(report(reported, 'by-candle', 6000)).toBeNull();
	});

	it("won't commit to a quest that isn't open, or report one that isn't ready", () => {
		expect(commit(emptyRecord(), 'by-candle', 'candle', 1).taken).toBe(0);
		expect(report(emptyRecord(), 'fontaine', 1)).toBeNull();
		const out = apply(emptyRecord(), { kind: 'room', room: 'parish-walk' });
		expect(report(out, 'fontaine', 1)).not.toBeNull();
	});

	it('pages come in the order earned', () => {
		const record = doneWith('fontaine', 'by-candle', 'lenoirs-tomb');
		expect(research(record)).toEqual(['fontaine', 'by-candle', 'lenoirs-tomb']);
	});
});

describe('tracking', () => {
	it('follows the chosen quest while it is open, else the first open', () => {
		expect(trackedQuest(['a', 'b'], 'b')).toBe('b');
		expect(trackedQuest(['a', 'b'], null)).toBe('a');
		expect(trackedQuest(['a', 'b'], 'gone')).toBe('a');
		expect(trackedQuest([], 'a')).toBeNull();
	});
});

describe('what the map and the kit need', () => {
	it('open room tasks name their rooms, until done', () => {
		expect(openTasks(upTo('carters-road'))).toEqual(['carters-bell', 'quarrymens-pick']);
		const record = upTo('what-they-took');
		expect(openTasks(record)).toEqual(['bricked-niche']);
		expect(includedRooms([record])).toContain('saints-crypt');
		// A party with different quests open needs every one's rooms.
		expect(includedRooms([upTo('familys-request'), record]).sort()).toEqual(
			['family-mausoleum', 'saints-crypt'].sort()
		);
		const niche = apply(record, { kind: 'task', task: 'bricked-niche' });
		expect(includedRooms([niche])).not.toContain('saints-crypt');
		expect(includedRooms([emptyRecord()])).toEqual([]);
	});

	it('the oath candle and the charge are taught once their quest is open, and stay known', () => {
		const taught = ['oath-candle', 'quarrymans-charge'];
		expect(learnedRecipes(emptyRecord())).toEqual([]);
		expect(learnedRecipes(upTo('carters-road'))).toEqual([]);
		expect(learnedRecipes(upTo('what-they-took'))).toEqual(taught);
		expect(learnedRecipes(upTo('last-procession'))).toEqual(taught);
	});
});
