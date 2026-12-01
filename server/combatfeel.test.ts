import { describe, expect, it } from 'vitest';
import { MELEE } from '../src/lib/content/combat.ts';
import { CREATURES } from '../src/lib/content/creatures.ts';
import { ITEMS } from '../src/lib/content/items.ts';
import { EVADE } from '../src/lib/content/player/evade.ts';
import type { Vec3 } from '../src/lib/shared/map/types.ts';
import { flanked, reaches } from './combat.ts';
import type { CreatureBody } from './creatures.ts';
import type { Session } from './session.ts';
import { Diver, useSessions } from './testing/harness.ts';

const open = useSessions();
const WINDUP = CREATURES.witch.attack.windup;

function witch(session: Session) {
	return session['creatures']['creatures'][0];
}

/** A diver right in front of the Walk's witch, facing her: she comes at them and winds up. */
function facingHer(session: Session): Diver {
	const d = new Diver(session, 'A');
	d.state.headlamp = 0;
	const her = witch(session);
	const [x, y, z] = her.body.position;
	// She faces up the hall (-z): stand 1.2 m in front of her, looking back at her.
	d.put([x, y, z - 1.2], Math.PI);
	for (let i = 0; i < 60 && her.mode !== 'attack'; i++) d.hold({}, 1 / 30);
	expect(her.mode).toBe('attack');
	expect(her.attackTime).toBeLessThan(WINDUP);
	return d;
}

describe('her strike, telegraphed', () => {
	it('lands on someone who stays in front of her through the wind-up', () => {
		const session = open(1);
		const d = facingHer(session);
		const before = d.state.sanity;
		d.hold({}, WINDUP + 0.2);
		expect(d.state.sanity).toBeLessThan(before - 20);
		const hit = d.socket
			.all('tick')
			.flatMap((t) => t.events)
			.find((e) => e.kind === 'playerHit');
		expect(hit && hit.kind === 'playerHit' && hit.amount).toBeGreaterThan(0);
	});

	it('misses someone who steps round behind her during it: she is committed', () => {
		const session = open(1);
		const d = facingHer(session);
		const her = witch(session);
		const before = d.state.sanity;
		const [x, y, z] = her.body.position;
		d.put([x, y, z + 1.2]);
		d.hold({}, WINDUP + 0.2);
		// Her strike would take 40; being near her (her dread) wears a little away either way.
		expect(d.state.sanity).toBeGreaterThan(before - 5);
	});

	it('misses someone who dodges in the wind-up, and costs them stamina', () => {
		const session = open(1);
		const d = facingHer(session);
		const before = d.state.sanity;
		const stamina = d.state.stamina;
		d.hold({ dodge: true }, 1 / 30);
		expect(d.state.dodging).toBeGreaterThan(0);
		expect(d.state.stamina).toBeLessThanOrEqual(stamina - EVADE.dodge.stamina + 1);
		d.hold({}, WINDUP);
		// Her strike would take 40; being near her (her dread) wears a little away either way.
		expect(d.state.sanity).toBeGreaterThan(before - 5);
	});

	it('is lost to a shove: she reels back, her strike undone', () => {
		const session = open(1);
		const d = facingHer(session);
		const her = witch(session);
		const before = d.state.sanity;
		const start = Math.hypot(
			her.body.position[0] - d.state.position[0],
			her.body.position[2] - d.state.position[2]
		);
		d.hold({ shove: true, yaw: Math.PI, pitch: 0 }, 1 / 30);
		expect(her.mode).toBe('agro');
		expect(her.staggered).toBeGreaterThan(0);
		d.hold({}, EVADE.shove.stagger * 0.8);
		const after = Math.hypot(
			her.body.position[0] - d.state.position[0],
			her.body.position[2] - d.state.position[2]
		);
		expect(after).toBeGreaterThan(start + 0.5);
		// Her strike would take 40; being near her (her dread) wears a little away either way.
		expect(d.state.sanity).toBeGreaterThan(before - 5);
		const shove = d.socket
			.all('tick')
			.flatMap((t) => t.events)
			.find((e) => e.kind === 'shove');
		expect(shove && shove.kind === 'shove' && shove.hits).toBe(1);
	});
});

describe('reach and shape', () => {
	const body = (x: number, z: number, yaw?: number): CreatureBody => ({
		id: 'c',
		position: [x, 0, z],
		height: 1.7,
		radius: 0.35,
		...(yaw !== undefined ? { yaw } : {})
	});
	const eye: Vec3 = [0, 1.5, 0];
	const ahead: Vec3 = [0, 0, -1];
	const spear = ITEMS['short-spear'].melee!;
	const spade = ITEMS['trench-spade'].melee!;
	const club = ITEMS['nail-club'].melee!;

	it('a thrust reaches its full length on its line, and nothing off it', () => {
		expect(reaches(spear, eye, ahead, body(0, -2.4))).not.toBeNull();
		expect(reaches(spear, eye, ahead, body(0.9, -1.2))).toBeNull();
		expect(reaches(spear, eye, ahead, body(0, 1))).toBeNull();
	});

	it('a sweep catches what is to the side, a little short of its reach', () => {
		expect(reaches(spade, eye, ahead, body(0.9, -1.2))).not.toBeNull();
		const far = spade.range * MELEE.sweepReach + 0.6;
		expect(reaches(spade, eye, ahead, body(0, -far))).toBeNull();
		// A spear goes further than a club, straight on.
		expect(reaches(club, eye, ahead, body(0, -2.4))).toBeNull();
	});

	it('a hit from behind or round the flank does more', () => {
		// Facing -z (yaw 0): someone at +z is behind it.
		expect(flanked(body(0, 0, 0), [0, 1.5, 2])).toBe(MELEE.flank.damage);
		expect(flanked(body(0, 0, 0), [0, 1.5, -2])).toBe(1);
		expect(flanked(body(0, 0), [0, 1.5, 2])).toBe(1);
	});
});

describe('hits carry what they need to be felt', () => {
	it('a creature hit says how hard, by whom and from where', () => {
		const session = open(1);
		const d = new Diver(session, 'A');
		d.state.flags.godMode = true;
		const her = witch(session);
		const [x, y, z] = her.body.position;
		d.put([x, y, z - 1.2], Math.PI);
		d.state.inventory.equipment.primary = { item: 'short-spear', count: 1 };
		d.state.inventory.selected = 0;
		d.hold({}, 0.5);
		d.hold({ attack: true, yaw: Math.PI, pitch: -0.2 }, 0.6);
		const hit = d.socket
			.all('tick')
			.flatMap((t) => t.events)
			.find((e) => e.kind === 'creatureHit');
		expect(hit && hit.kind === 'creatureHit' && hit.amount).toBeGreaterThan(0);
		expect(hit && hit.kind === 'creatureHit' && hit.by).toBe(d.id);
		expect(hit && hit.kind === 'creatureHit' && hit.from).not.toBeNull();
	});
});
