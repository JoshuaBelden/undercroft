import type { Db } from 'mongodb';
import { describe, expect, it } from 'vitest';
import { LocalDb } from '../localdb/LocalDb.ts';
import { runMigrations } from './migrations.ts';

describe('migrations', () => {
	it('the Absalom reset clears quests and rite progress once, and keeps everything else', async () => {
		const db = new LocalDb() as unknown as Db;
		const explorers = db.collection<{ _id: string; money: number; quests?: unknown }>('explorers');
		await explorers.insertOne({ _id: 'e1', money: 300, quests: { quests: {}, flags: ['x'] } });
		await db.collection('progress').insertOne({ _id: 'e1:gloaming', clues: 3 } as never);
		await runMigrations(db);
		expect(await explorers.findOne({ _id: 'e1' })).toEqual({ _id: 'e1', money: 300 });
		expect(await db.collection('progress').countDocuments({})).toBe(0);
		// Done once: new progress made after it is left alone.
		await db.collection('progress').insertOne({ _id: 'e1:absalom', resolved: true } as never);
		await runMigrations(db);
		expect(await db.collection('progress').countDocuments({})).toBe(1);
	});
});
