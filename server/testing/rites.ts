import { afterEach, beforeEach } from 'vitest';
import { AFFLICTIONS, type RiteSpec } from '../../src/lib/content/afflictions.ts';

/**
 * A small rite for testing the machinery (docs/dev/rite.md): two things to carry, each taught by a
 * quest, and no quest needed to begin it (Absalom's own is gated by the last quest).
 */
export const TEST_RITE: RiteSpec = {
	requirements: [
		{ item: 'candle', count: 5 },
		{ item: 'chalk', count: 1 }
	],
	seconds: 5,
	reach: 3,
	clues: [
		{ quest: 'by-candle', reveals: 'candle', text: 'Five candles, never four.' },
		{ quest: 'walls-of-bone', reveals: 'chalk', text: 'A ring drawn in chalk.' }
	]
};

/** For the tests in this file: Absalom's rite is `spec` (the real one again after each). */
export function useRite(spec: RiteSpec): void {
	const real = AFFLICTIONS.absalom.rite;
	beforeEach(() => {
		AFFLICTIONS.absalom.rite = spec;
	});
	afterEach(() => {
		AFFLICTIONS.absalom.rite = real;
	});
}
