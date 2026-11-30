import type { KeptRopes } from '../src/lib/shared/items/types.ts';
import { getDb } from './db.ts';
import { log } from './log.ts';

/**
 * What the catacombs remember of a host's expeditions (docs/dev/persistence.md), kept across
 * them: for now, the pitons hammered in and the ropes tied to them. Kept by host and map: every
 * expedition a party goes on is its host's, so whoever in the party sets a piton or ties a rope,
 * it is kept under the host, and every later expedition that host leads finds it there.
 */
interface CatacombsDoc {
	/** `<host explorer>:<map>` */
	_id: string;
	host: string;
	map: string;
	ropes: KeptRopes;
}

const COLLECTION = 'catacombs';

/**
 * Stored in MongoDB (the desktop app's LocalDb is the same); without a database it is kept in
 * memory, so it lasts until the server restarts.
 */
export class Catacombs {
	private memory = new Map<string, KeptRopes>();

	/** The pitons and tied ropes this host's expeditions have left in this map (none yet: empty). */
	async ropes(host: string, map: string): Promise<KeptRopes> {
		const k = key(host, map);
		const db = getDb();
		if (db) {
			try {
				const doc = await db.collection<CatacombsDoc>(COLLECTION).findOne({ _id: k });
				if (doc?.ropes) return doc.ropes;
			} catch (error) {
				log.warn(`Could not read the catacombs: ${(error as Error).message}`);
			}
		}
		return structuredClone(this.memory.get(k) ?? { pitons: [], tied: [] });
	}

	/** What is there now, as it should be found next time. */
	keepRopes(host: string, map: string, ropes: KeptRopes): void {
		const k = key(host, map);
		this.memory.set(k, structuredClone(ropes));
		const db = getDb();
		if (!db) return;
		db.collection<CatacombsDoc>(COLLECTION)
			.updateOne({ _id: k }, { $set: { host, map, ropes } }, { upsert: true })
			.catch((error: Error) => log.warn(`Could not keep the catacombs: ${error.message}`));
	}
}

function key(host: string, map: string): string {
	return `${host}:${map}`;
}
