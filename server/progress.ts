import { getDb } from './db.ts';
import { log } from './log.ts';

/** What one player has learned about one Affliction's rite, kept across expeditions. */
interface ProgressDoc {
	/** `<player>:<affliction>` */
	_id: string;
	player: string;
	affliction: string;
	/** The rite has been performed: the Affliction is resolved for this player. */
	resolved?: boolean;
}

const COLLECTION = 'progress';

/**
 * Rite progress per player and Affliction. Stored in MongoDB; without a database it is kept in
 * memory, so it lasts until the server restarts. Players are identified by the id their browser
 * sends in `hello` until accounts exist (Phase 5). See docs/dev/rite.md.
 */
export class Progress {
	private memory = new Map<string, { resolved: boolean }>();

	/** What one player knows: whether they have resolved it. */
	async of(player: string, affliction: string): Promise<{ resolved: boolean }> {
		const k = key(player, affliction);
		let resolved = this.memory.get(k)?.resolved ?? false;
		const db = getDb();
		if (db) {
			try {
				const doc = await db.collection<ProgressDoc>(COLLECTION).findOne({ _id: k });
				resolved ||= doc?.resolved === true;
			} catch (error) {
				log.warn(`Could not read rite progress: ${(error as Error).message}`);
			}
		}
		return { resolved };
	}

	/** Record the resolution, once performed. */
	record(players: string[], affliction: string, progress: { resolved?: boolean }): void {
		if (players.length === 0) return;
		for (const player of players) {
			const k = key(player, affliction);
			const now = this.memory.get(k) ?? { resolved: false };
			this.memory.set(k, { resolved: now.resolved || progress.resolved === true });
		}
		const db = getDb();
		if (!db) return;
		const operations = players.map((player) => ({
			updateOne: {
				filter: { _id: key(player, affliction) },
				update: {
					$setOnInsert: { player, affliction },
					...(progress.resolved ? { $set: { resolved: true } } : {})
				},
				upsert: true
			}
		}));
		db.collection<ProgressDoc>(COLLECTION)
			.bulkWrite(operations)
			.catch((error: Error) => log.warn(`Could not save rite progress: ${error.message}`));
	}

	/** Forget what these players know: unresolved (a player's reset, or an admin's). */
	async reset(players: string[], affliction: string): Promise<void> {
		const keys = players.map((player) => key(player, affliction));
		for (const k of keys) this.memory.delete(k);
		try {
			await getDb()
				?.collection<ProgressDoc>(COLLECTION)
				.deleteMany({ _id: { $in: keys } });
		} catch (error) {
			log.warn(`Could not reset rite progress: ${(error as Error).message}`);
		}
	}
}

function key(player: string, affliction: string): string {
	return `${player}:${affliction}`;
}
