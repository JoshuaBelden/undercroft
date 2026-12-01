import { describe, expect, it } from 'vitest';
import { LOOTABLES } from '../../content/lootables.ts';
import { openable } from '../items/lootables.ts';
import { realMap } from '../testing/maps.ts';
import { roomCrates } from './crates.ts';
import { MAP_PIECES } from './fixed.ts';

// The fixed map's lootables: one at every marker its rooms have (fixed.test.ts checks each fits).
describe('lootables in the map', () => {
	it('are the same every time, each with its own id', () => {
		const map = realMap(1);
		expect(roomCrates(map, MAP_PIECES)).toEqual(roomCrates(map, MAP_PIECES));
		const ids = map.crates.map((crate) => crate.id);
		expect(new Set(ids).size).toBe(ids.length);
	});

	it('never are a kind nothing can open yet', () => {
		for (const crate of realMap(1).crates) {
			expect(openable(LOOTABLES[crate.kind ?? 'crate']), crate.kind).toBe(true);
		}
	});

	it('have the dead, trunks, and a little of everything else', () => {
		const kinds = new Map<string, number>();
		for (const crate of realMap(1).crates) {
			kinds.set(crate.kind ?? 'crate', (kinds.get(crate.kind ?? 'crate') ?? 0) + 1);
		}
		for (const kind of [
			'corpse',
			'trunk',
			'niche',
			'bonePile',
			'toolChest',
			'locker',
			'sarcophagus'
		]) {
			expect(kinds.get(kind), kind).toBeGreaterThan(0);
		}
	});

	it('each knows the kind of room it is in, for the loot that belongs there', () => {
		const map = realMap(1);
		const rooms = map.crates.filter((crate) => crate.rooms?.length);
		expect(rooms.length).toBeGreaterThan(map.crates.length / 2);
	});
});
