import type { Db } from 'mongodb';

/**
 * One-time changes to saved data, run as the database connects (`ensureIndexes`), each once: a
 * `migrations` document marks each done. Add new ones at the end; never change one that has run.
 */
interface MigrationDoc {
	_id: string;
	at: Date;
}

const MIGRATIONS: { id: string; run: (db: Db) => Promise<void> }[] = [
	{
		// The Gloaming became Absalom, and Fontaine's quests were rewritten around the fixed map
		// (docs/dev/quests.md): everyone's quests and rite progress start again. Items, coin and
		// levels are kept.
		id: 'absalom-quests-reset',
		run: async (db) => {
			await db.collection('explorers').updateMany({}, { $unset: { quests: '' } });
			await db.collection('progress').deleteMany({});
		}
	}
];

/** Run every migration that hasn't run on this database yet. */
export async function runMigrations(db: Db): Promise<void> {
	const done = db.collection<MigrationDoc>('migrations');
	for (const migration of MIGRATIONS) {
		if (await done.findOne({ _id: migration.id })) continue;
		await migration.run(db);
		await done.insertOne({ _id: migration.id, at: new Date() });
	}
}
