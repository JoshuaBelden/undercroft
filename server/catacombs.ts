import type { Kept } from '../src/lib/shared/items/types.ts';
import { getDb } from './db.ts';
import { log } from './log.ts';

/**
 * What the catacombs remember of a host's expeditions (docs/dev/persistence.md), kept across
 * them: the pitons hammered in and the ropes tied to them, the locked doors opened, and the newest
 * chalk marks. Kept by host and map: every expedition a party goes on is its host's, so whatever
 * anyone in the party leaves is kept under the host, and every later expedition that host leads
 * finds it there.
 */
interface CatacombsDoc extends Partial<Kept> {
	/** `<host explorer>:<map>` */
	_id: string;
	host: string;
	map: string;
}

const COLLECTION = 'catacombs';

/** Nothing left yet. */
function empty(): Kept {
	return { ropes: { pitons: [], tied: [] }, doors: [], marks: [], walls: [] };
}

/**
 * Stored in MongoDB (the desktop app's LocalDb is the same); without a database it is kept in
 * memory, so it lasts until the server restarts.
 */
export class Catacombs {
	private memory = new Map<string, Kept>();

	/** What this host's expeditions have left in this map (each part empty if nothing yet). */
	async kept(host: string, map: string): Promise<Kept> {
		const k = key(host, map);
		const db = getDb();
		if (db) {
			try {
				const doc = await db.collection<CatacombsDoc>(COLLECTION).findOne({ _id: k });
				if (doc) {
					const none = empty();
					return {
						ropes: doc.ropes ?? none.ropes,
						doors: doc.doors ?? none.doors,
						marks: doc.marks ?? none.marks,
						walls: doc.walls ?? none.walls
					};
				}
			} catch (error) {
				log.warn(`Could not read the catacombs: ${(error as Error).message}`);
			}
		}
		return structuredClone(this.memory.get(k) ?? empty());
	}

	/** Parts of it as they are now, as they should be found next time (each part written over). */
	keep(host: string, map: string, part: Partial<Kept>): void {
		const k = key(host, map);
		this.memory.set(k, { ...(this.memory.get(k) ?? empty()), ...structuredClone(part) });
		const db = getDb();
		if (!db) return;
		db.collection<CatacombsDoc>(COLLECTION)
			.updateOne({ _id: k }, { $set: { host, map, ...part } }, { upsert: true })
			.catch((error: Error) => log.warn(`Could not keep the catacombs: ${error.message}`));
	}
}

function key(host: string, map: string): string {
	return `${host}:${map}`;
}
