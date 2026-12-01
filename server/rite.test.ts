import { describe, expect, it } from 'vitest';
import { newStack } from '../src/lib/shared/items/inventory.ts';
import { MAP_PIECES } from '../src/lib/shared/map/fixed.ts';
import { Crates } from './crates.ts';
import { RiteDirector } from './rite.ts';
import { mapFixture } from './testing/harness.ts';
import { HINTED_RITE } from './testing/rites.ts';

// The machinery of hints and carried things, on a rite that has them.
const SPEC = HINTED_RITE;
const map = mapFixture(1);

describe('RiteDirector', () => {
	it('each hint found reveals what the next one names, and the last reveals everything', () => {
		const rite = new RiteDirector(SPEC, map.layout, MAP_PIECES);
		expect(rite.snapshot().requirements.every((r) => r === null)).toBe(true);
		const first = rite.find()!;
		expect(first.text).toBe(SPEC.clues[0].text);
		expect(first.requirements).toEqual([SPEC.clues[0].reveals]);
		for (let i = 1; i < SPEC.clues.length; i++) rite.find();
		expect(rite.complete).toBe(true);
		expect(rite.roomKnown).toBe(true);
		expect(rite.find()).toBeNull();
		expect(rite.snapshot().room).toBe(SPEC.room);
		rite.reset();
		expect(rite.clues).toBe(0);
		rite.reveal(2.7);
		expect(rite.clues).toBe(2);
		rite.reveal(99);
		expect(rite.clues).toBe(SPEC.clues.length);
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
