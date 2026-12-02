import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, type Look } from '../src/lib/shared/player/look.ts';
import { config } from './config.ts';
import { Diver, useSessions, wait } from './testing/harness.ts';

const open = useSessions();

const DRESSED: Look = {
	body: 'female',
	face: 2,
	shape: { build: -0.25, lips: 0.4 },
	wear: {
		hair: 'hair-braid',
		shirt: 'shirt-sweater',
		pants: 'pants-work',
		jacket: 'jacket-leather',
		boots: 'boots-hiking'
	},
	tints: { skin: '#4e3022', hair: '#1b1716', jacket: '#6e1f22' }
};

/** How each player looks goes out with their state, so everyone draws them the same. */
describe('looks', () => {
	it('sends each player’s look to everyone in every tick', () => {
		const session = open(1);
		const a = new Diver(session, 'A', undefined, undefined, DRESSED);
		const b = new Diver(session, 'B');
		wait(0.2);
		for (const diver of [a, b]) {
			const tick = diver.socket.last('tick');
			const players = tick?.type === 'tick' ? tick.players : [];
			expect(players.find((p) => p.id === a.id)?.look).toEqual(DRESSED);
			expect(players.find((p) => p.id === b.id)?.look).toEqual(DEFAULT_LOOK);
		}
	});

	it('the admin look command dresses a player for the rest of the run, for everyone', () => {
		config.devMode = true;
		const session = open(1);
		const a = new Diver(session, 'A');
		const b = new Diver(session, 'B');
		session.admin(a.id, { kind: 'look', look: DRESSED });
		wait(0.2);
		const tick = b.socket.last('tick');
		const players = tick?.type === 'tick' ? tick.players : [];
		expect(players.find((p) => p.id === a.id)?.look).toEqual(DRESSED);
	});
});
