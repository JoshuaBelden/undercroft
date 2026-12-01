import { describe, expect, it } from 'vitest';
import { CREATURES } from '../src/lib/content/creatures.ts';
import { placementLookup } from '../src/lib/shared/map/doors.ts';
import type { Vec3 } from '../src/lib/shared/map/types.ts';
import type { Creature } from './creatures.ts';
import type { Session } from './session.ts';
import { Diver, useSessions } from './testing/harness.ts';

// The critters of the Under-Parish (docs/dev/creatures.md#critters): rats at their nests, spiders
// on the ceilings, each where the map's lairs put them.
const open = useSessions();
const nest = CREATURES.rat.nest!;
const hang = CREATURES.spider.hang!;

function all(session: Session, kind: string): Creature[] {
	return session['creatures']['creatures'].filter((c) => c.def.id === kind);
}

/** The Rat Warren's rats, the nest a diver (lamp off, out of harm's way) is about to stir. */
function warren(session: Session): Creature[] {
	const placementAt = placementLookup(session.layout, session.pieces);
	const room = session.layout.placements.findIndex((p) => p.piece === 'rat-warren');
	return all(session, 'rat').filter((c) => placementAt(c.anchor) === room);
}

function diver(session: Session): Diver {
	const d = new Diver(session, 'A');
	d.state.flags.godMode = true;
	d.state.headlamp = 0;
	d.hold({}, 0.2);
	return d;
}

/** A floor spot `d` m from a creature's nest or spot, across. */
function beside(c: Creature, d: number): Vec3 {
	return [c.anchor[0] + d, c.anchor[1], c.anchor[2]];
}

describe('rats at their nest', () => {
	it('sit there: nothing stirs them but someone close, however bright their lamp', () => {
		const session = open(1);
		const d = diver(session);
		const [rat] = warren(session);
		expect(rat.nest).toBe(true);
		// Clear of the whole huddle (each within half its stirring distance of the first).
		d.put(session['freeSpot'](beside(rat, nest.near + nest.disturb / 2 + 2)));
		d.state.headlamp = 2;
		const look = d.lookAt(rat.body.position);
		d.hold(look, 3);
		expect(rat.mode).toBe('idle');
	});

	it('someone right by the nest, or a noise by it, brings the whole nest out', () => {
		const session = open(1);
		const d = diver(session);
		const rats = warren(session);
		expect(rats.length).toBeGreaterThan(2);
		d.put(session['freeSpot'](beside(rats[0], 1)));
		d.hold({}, 0.2);
		expect(rats.every((r) => r.mode === 'agro' || r.mode === 'attack')).toBe(true);

		// A noise near another nest: it comes to look. One far from it: nothing.
		const lodge = all(session, 'rat').filter((r) => r.mode === 'idle');
		const [sitting] = lodge;
		session['creatures'].hear(beside(sitting, nest.disturb + 3), 30, null);
		expect(sitting.mode).toBe('idle');
		session['creatures'].hear(beside(sitting, nest.disturb - 2), 4, null);
		expect(sitting.mode).toBe('alert');
	});

	it('goes no further than its leash from the nest, then goes home and settles', () => {
		const session = open(1);
		const d = diver(session);
		const [rat] = warren(session);
		d.put(session['freeSpot'](beside(rat, 1)));
		d.hold({}, 0.2);
		expect(rat.mode === 'agro' || rat.mode === 'attack').toBe(true);
		// Out past its leash after them: it turns back.
		rat.mode = 'agro';
		rat.body.position = [rat.anchor[0] + nest.leash + 1, rat.anchor[1], rat.anchor[2]];
		d.put(session['freeSpot']([rat.anchor[0] + nest.leash + 3, rat.anchor[1], rat.anchor[2]]));
		session['creatures'].step([]);
		expect(rat.mode).toBe('patrol');
		expect(rat.target).toBeNull();
	});

	it('a lamp turned on it sends it scurrying home, deaf for a while', () => {
		const session = open(1);
		const d = diver(session);
		const [rat] = warren(session);
		d.put(session['freeSpot'](beside(rat, 1.5)));
		d.hold(d.lookAt(rat.body.position), 0.2);
		expect(rat.mode === 'agro' || rat.mode === 'attack').toBe(true);
		rat.mode = 'agro';
		d.state.headlamp = 1;
		d.hold(d.lookAt(rat.body.position), 0.1);
		// Gone home (or on its way), after no one.
		expect(['patrol', 'idle']).toContain(rat.mode);
		expect(rat.target).toBeNull();
		expect(rat.calm).toBeGreaterThan(0);
		// Scattered, it hears nothing, and someone by it doesn't stir it.
		const mode = rat.mode;
		session['creatures'].hear(rat.body.position, 10, null);
		expect(rat.mode).toBe(mode);
	});
});

describe('spiders on the ceiling', () => {
	it('wait up there, over a way in, until someone passes under, then drop on them', () => {
		const session = open(1);
		const d = diver(session);
		const spiders = all(session, 'spider');
		expect(spiders.length).toBeGreaterThan(0);
		const spider = spiders.find((s) => s.hanging)!;
		expect(spider).toBeDefined();
		const up = spider.body.position[1] - spider.anchor[1];
		expect(up).toBeGreaterThan(1.5);
		expect(up).toBeLessThanOrEqual(hang.height);
		// Close by, but not under it: it waits, and doesn't fall.
		d.put(session['freeSpot'](beside(spider, 2)));
		d.hold({}, 1);
		expect(spider.hanging).toBe(true);
		expect(spider.body.position[1] - spider.anchor[1]).toBeCloseTo(up, 3);
		expect(d.socket.last('tick')!.creatures.find((c) => c.id === spider.id)?.hanging).toBe(true);
		// Under it.
		d.put(spider.anchor);
		d.hold({}, 1);
		expect(spider.hanging).toBe(false);
		expect(spider.target).toBe(d.id);
		expect(spider.body.position[1] - spider.anchor[1]).toBeLessThan(0.5);
		expect(
			d.socket.last('tick')!.creatures.find((c) => c.id === spider.id)?.hanging
		).toBeUndefined();
	});

	it('hurt up there, it drops and comes for whoever hurt it', () => {
		const session = open(1);
		const d = diver(session);
		const spider = all(session, 'spider').find((s) => s.hanging)!;
		d.put(session['freeSpot'](beside(spider, 2)));
		session['creatures'].damage(spider.id, 1, { id: d.id, state: d.state });
		d.hold({}, 0.5);
		expect(spider.hanging).toBe(false);
		expect(spider.target).toBe(d.id);
	});
});

describe('admin: stir critters', () => {
	it('brings out every nest and drops every spider near the admin', () => {
		const session = open(1);
		const d = diver(session);
		const [rat] = warren(session);
		d.put(session['freeSpot'](beside(rat, 8)));
		session.admin(d.id, { kind: 'stirCritters' });
		expect(warren(session).every((r) => r.target === d.id)).toBe(true);
	});
});
