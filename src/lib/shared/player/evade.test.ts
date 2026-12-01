import { describe, expect, it } from 'vitest';
import { EVADE } from '../../content/player/evade.ts';
import { SIM_RATE } from '../constants.ts';
import { FLOOR, worldOf } from '../testing/maps.ts';
import { createPlayerState, idleFrame, stepPlayer } from './simulate.ts';
import type { InputFrame, PlayerState, SimEvent } from './types.ts';

const world = worldOf([FLOOR]);
const DT = 1 / SIM_RATE;

function run(s: PlayerState, input: Partial<InputFrame>, frames: number, events: SimEvent[] = []) {
	for (let i = 0; i < frames; i++)
		stepPlayer(
			s,
			{ ...idleFrame(i, s), ...input, seq: i },
			world,
			DT,
			undefined,
			undefined,
			events
		);
	return s;
}

describe('dodge and shove', () => {
	it('a dodge steps you back when standing still, a fresh press each time, and costs stamina', () => {
		const s = run(createPlayerState([0, 0, 0], 0), {}, SIM_RATE / 2);
		const stamina = s.stamina;
		const events: SimEvent[] = [];
		run(s, { dodge: true }, 1, events);
		expect(stamina - s.stamina).toBeGreaterThanOrEqual(EVADE.dodge.stamina - 1);
		run(s, { dodge: true }, SIM_RATE, events);
		// Back from where you look (yaw 0 looks along -z): +z.
		expect(s.position[2]).toBeGreaterThan(EVADE.dodge.speed * EVADE.dodge.seconds * 0.6);
		expect(events.filter((e) => e.kind === 'dodge')).toHaveLength(1);
	});

	it('a shove is an event along your aim; not again until the cooldown is past', () => {
		const s = run(createPlayerState([0, 0, 0], 0), {}, SIM_RATE / 2);
		const events: SimEvent[] = [];
		run(s, { shove: true }, 1, events);
		run(s, { shove: false }, 1, events);
		run(s, { shove: true }, 1, events);
		expect(events.filter((e) => e.kind === 'shove')).toHaveLength(1);
		run(s, { shove: false }, Math.ceil(EVADE.cooldown * SIM_RATE), events);
		run(s, { shove: true }, 1, events);
		expect(events.filter((e) => e.kind === 'shove')).toHaveLength(2);
	});

	it('neither while crawling', () => {
		const s = run(createPlayerState([0, 0, 0], 0), { stance: 'crawl' }, SIM_RATE);
		const events: SimEvent[] = [];
		run(s, { stance: 'crawl', dodge: true }, 1, events);
		run(s, { stance: 'crawl', shove: true }, 1, events);
		expect(events).toEqual([]);
	});
});
