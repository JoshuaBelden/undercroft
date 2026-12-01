import { describe, expect, it } from 'vitest';
import { CREATURES } from '../../content/creatures.ts';
import { createPlayerState } from '../player/simulate.ts';
import { creatureLight, halfLightVisible, ROOM_LIGHT } from './visibility.ts';

describe('seeing a creature', () => {
	// One that hides in the dark (a band), and a player with their lamp off, nowhere near.
	const rat = CREATURES.rat;
	const dark = createPlayerState([50, 0, 50], 0);
	dark.headlamp = 0;

	it('one with a band is not, in the dark with no lamp on it', () => {
		const light = creatureLight(null, [dark], [0, 0, 0], rat.height);
		expect(light).toBe(0);
		expect(halfLightVisible(light, rat.visibleBand)).toBe(false);
	});

	it('one with a band is, standing in a lit room, lamp or not', () => {
		const light = creatureLight(null, [dark], [0, 0, 0], rat.height, true);
		expect(light).toBe(ROOM_LIGHT);
		expect(halfLightVisible(light, rat.visibleBand)).toBe(true);
	});

	it('the witch always is: she has no band', () => {
		expect(CREATURES.witch.visibleBand).toBeUndefined();
		expect(halfLightVisible(0, CREATURES.witch.visibleBand)).toBe(true);
	});
});
