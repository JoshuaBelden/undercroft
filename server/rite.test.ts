import { describe, expect, it } from 'vitest';
import { addItem, newStack } from '../src/lib/shared/items/inventory.ts';
import { createPlayerState } from '../src/lib/shared/player/simulate.ts';
import { MAP_PIECES } from '../src/lib/shared/map/fixed.ts';
import { Crates } from './crates.ts';
import { RiteDirector } from './rite.ts';
import { standTestRiteSite } from '../src/lib/shared/testing/maps.ts';
import { mapFixture } from './testing/harness.ts';
import { TEST_RITE } from './testing/rites.ts';

// What the quests teach of a rite, and where it is performed.
const SPEC = TEST_RITE;
const map = mapFixture(1);

describe('RiteDirector', () => {
	it('knows what the quests done have taught: each its line and what it names, then everything', () => {
		const rite = new RiteDirector(SPEC, map.layout, MAP_PIECES);
		expect(rite.snapshot().requirements).toEqual([null, null]);
		expect(rite.snapshot().hints).toEqual([]);
		rite.taught = new Set([SPEC.clues[0].quest]);
		expect(rite.snapshot().hints).toEqual([SPEC.clues[0].text]);
		expect(rite.snapshot().requirements).toEqual([{ item: 'candle', count: 5 }, null]);
		rite.taught = new Set(SPEC.clues.map((clue) => clue.quest));
		expect(rite.snapshot().requirements.every((r) => r !== null)).toBe(true);
	});

	it('is performed at any rite site, carrying everything; nowhere else', () => {
		const pieces = { ...MAP_PIECES };
		standTestRiteSite(map.layout, pieces);
		const rite = new RiteDirector(SPEC, map.layout, pieces);
		expect(rite.sites.length).toBeGreaterThan(0);
		const [site] = rite.sites;
		const state = createPlayerState([site[0] + 1, site[1], site[2]], 0);
		expect(rite.canPerform(state)).toBe(false);
		for (const { item, count } of SPEC.requirements)
			addItem(state.inventory, newStack(item, count, 99));
		expect(rite.canPerform(state)).toBe(true);
		state.position = [site[0] + SPEC.reach + 1, site[1], site[2]];
		expect(rite.canPerform(state)).toBe(false);
		state.position = [site[0], site[1] + 4, site[2]];
		expect(rite.canPerform(state)).toBe(false);
	});
});

describe('Crates', () => {
	it('a full crate makes room for a placed item by losing its commonest thing', () => {
		const store = new Crates(map.world, map.layout.crates, map.nav, map.start, map.seed);
		const [{ crate }] = store.list();
		for (let i = 0; i < crate.slots.length + 2; i++) store.stowIn(crate.id, newStack('pendant'));
		expect(crate.slots.every((s) => s?.item === 'pendant')).toBe(true);
		expect(store.stowIn('nope', newStack('pendant'))).toBe(false);
		store.removeItem('pendant');
		expect(crate.slots.every((s) => s === null)).toBe(true);
	});

	it('refilling keeps what was put in on purpose', () => {
		const store = new Crates(map.world, map.layout.crates, map.nav, map.start, map.seed);
		const [{ crate }] = store.list();
		store.stowIn(crate.id, newStack('hand-of-glory'));
		store.fill();
		expect(crate.slots.some((s) => s?.item === 'hand-of-glory')).toBe(true);
	});

	it('with no crates there is nowhere to stow anything', () => {
		const store = new Crates(map.world, [], map.nav, map.start, map.seed);
		expect(store.stow(newStack('pendant'), { pick: () => null } as never)).toBe(false);
		expect(store.get('c1')).toBeNull();
	});
});
