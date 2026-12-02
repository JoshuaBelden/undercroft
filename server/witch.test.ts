import { describe, expect, it } from 'vitest';
import { CREATURES, DEPTH_STRENGTH } from '../src/lib/content/creatures.ts';
import { UNDER_PARISH } from '../src/lib/content/map/under-parish.ts';
import { placementLookup } from '../src/lib/shared/map/doors.ts';
import type { Vec3 } from '../src/lib/shared/map/types.ts';
import type { Session } from './session.ts';
import { Diver, useSessions } from './testing/harness.ts';

const open = useSessions();
const modes = CREATURES.witch.modes!;

/** The Parish Walk's witch (the only creature on the fixed map). */
/** The Parish Walk's witch: the one at a post in the Walk (the map's first lair). */
function witch(session: Session) {
	const walk = session.layout.placements.findIndex((p) => p.piece === 'parish-walk');
	const at = session['creatures']['creatures'].find(
		(c) =>
			c.def.id === 'witch' &&
			c.post &&
			session.layout.placements[walk] &&
			Math.abs(c.post.position[2] - session.layout.placements[walk].position[2] - 32.4) < 1
	);
	expect(at).toBeDefined();
	return at!;
}

/** Where the Walk is, and a spot in it: across (x), down the hall from its entrance (m, game z). */
function walk(session: Session, along: number, floor: number): Vec3 {
	const p = session.layout.placements.find((pl) => pl.piece === 'parish-walk')!.position;
	return [p[0], p[1] + floor, p[2] + along];
}

/** A diver, lamp off, standing somewhere she can't see: the Sewer, where they come in. */
function diver(session: Session): Diver {
	const d = new Diver(session, 'A');
	d.state.flags.godMode = true;
	d.state.headlamp = 0;
	d.hold({}, 0.2);
	return d;
}

describe('the Parish Walk witch', () => {
	it('stands at her post, idle, then patrols, and walks back to it to idle again', () => {
		const session = open(1);
		diver(session);
		const her = witch(session);
		expect(her.def.id).toBe('witch');
		expect(her.mode).toBe('idle');
		expect(her.modeLeft).toBeGreaterThan(modes.idle - 1);
		const post = [...her.body.position];
		expect(post[2]).toBeCloseTo(walk(session, 32.4, 0)[2], 0);
		// A minute at her post.
		her.modeLeft = 0.1;
		session['creatures'].step([]);
		session['creatures'].step([]);
		expect(her.mode).toBe('patrol');
		expect(her.modeLeft).toBe(modes.patrolTime);
		// Her patrol done, she goes back and idles there.
		her.modeLeft = 0;
		for (let i = 0; i < 30 * 40 && her.mode !== 'idle'; i++) session['creatures'].step([]);
		expect(her.mode).toBe('idle');
		expect(Math.hypot(her.body.position[0] - post[0], her.body.position[2] - post[2])).toBeLessThan(
			2
		);
	});

	it('sees someone in the lit Walk with their lamp off, and closes in before she runs', () => {
		const session = open(1);
		const d = diver(session);
		const her = witch(session);
		// Up the hall in front of her, about 22 m off (in sight, past her aggro range): she comes to look.
		d.put(walk(session, 10, 0));
		d.hold({}, 0.2);
		expect(['alert', 'investigate']).toContain(her.mode);
		// Within her aggro range, still seen: she runs at them.
		d.put([her.body.position[0], her.body.position[1], her.body.position[2] - 6]);
		d.hold({}, 0.2);
		expect(['agro', 'attack']).toContain(her.mode);
		expect(her.bursting).toBe(true);
	});

	it('outside a lit room, only sees someone by their lamp', () => {
		const session = open(1);
		const d = diver(session);
		const her = witch(session);
		session['creatures'].litAt = () => false;
		d.put(walk(session, 10, 0));
		d.hold({}, 0.2);
		expect(her.mode).toBe('idle');
		d.state.headlamp = 2;
		d.hold({}, 0.2);
		expect(['alert', 'investigate']).toContain(her.mode);
	});

	it('never notices someone dark and still, crouched with the lamp off, however close', () => {
		const session = open(1);
		const d = diver(session);
		const her = witch(session);
		session['creatures'].litAt = () => false;
		const [x, y, z] = her.body.position;
		d.put([x, y, z - 5]);
		d.hold({ stance: 'crouch' }, 3);
		expect(her.mode).toBe('idle');
	});

	it('is alerted before she comes at anyone, even someone she notices close', () => {
		const session = open(1);
		const d = diver(session);
		const her = witch(session);
		const [x, y, z] = her.body.position;
		// In the lit Walk, 6 m in front of her: she notices them, and is alerted first.
		d.put([x, y, z - 6]);
		session['creatures'].step([{ id: d.id, state: d.state }]);
		expect(her.mode).toBe('alert');
		session['creatures'].step([{ id: d.id, state: d.state }]);
		expect(her.mode).toBe('agro');
	});

	it('notices bright light from further than dim (35 m and 25 m)', () => {
		const session = open(1);
		const d = diver(session);
		const her = witch(session);
		session['creatures'].litAt = () => false;
		// About 30 m up the hall in front of her: beyond dim, within bright.
		d.put(walk(session, 2.4, 0));
		d.state.headlamp = 1;
		d.hold({}, 0.2);
		expect(her.mode).toBe('idle');
		d.state.headlamp = 2;
		d.hold({}, 0.2);
		expect(['alert', 'investigate']).toContain(her.mode);
	});

	it('comes to look at a noise from as far as she notices anything loud', () => {
		const session = open(1);
		diver(session);
		const her = witch(session);
		const [x, y, z] = her.body.position;
		session['creatures'].hear([x, y, z - modes.notice.loud + 2], 2, null);
		expect(her.mode).toBe('alert');
		const far = open(2);
		diver(far);
		const other = witch(far);
		const [ox, oy, oz] = other.body.position;
		far['creatures'].hear([ox, oy, oz - modes.notice.loud - 3], 2, null);
		expect(other.mode).toBe('idle');
	});

	it('hears walking from 25 m; Soft Step carries steps less far', () => {
		/** A diver walking in the dark about 20 m in front of her; whether she noticed. */
		const hears = (moveNoise: number) => {
			const session = open(1);
			const d = diver(session);
			const her = witch(session);
			session['creatures'].litAt = () => false;
			d.state.mods.moveNoise = moveNoise;
			d.put(walk(session, 12.4, 0));
			d.hold({ moveX: 1 }, 0.5);
			return her.mode !== 'idle';
		};
		expect(hears(1)).toBe(true);
		// Soft Step at its last rank: 35% less far, about 16 m.
		expect(hears(0.65)).toBe(false);
	});

	it('gives up the chase once they have been out of her sight for 30 s, and patrols', () => {
		const session = open(1);
		const d = diver(session);
		const her = witch(session);
		d.put([her.body.position[0], her.body.position[1], her.body.position[2] - 6]);
		d.hold({}, 0.2);
		expect(['agro', 'attack']).toContain(her.mode);
		// Gone where she can't see them, far off.
		d.descend();
		d.hold({}, modes.lose - 2);
		expect(['agro', 'attack']).toContain(her.mode);
		d.hold({}, 3);
		expect(her.mode).toBe('patrol');
	});
});

describe('the creatures of the Under-Parish, by depth', () => {
	it('live in their own rooms, each as strong as its depth: the Walk witch at half', () => {
		const session = open(1);
		diver(session);
		const placementAt = placementLookup(session.layout, session.pieces);
		const lairs = UNDER_PARISH.lairs;
		for (const c of session['creatures']['creatures']) {
			const index = placementAt(c.body.position);
			expect(index, c.def.id).not.toBeNull();
			const placement = session.layout.placements[index!];
			expect(
				lairs.some((l) => l.kind === c.def.id && l.room === placement.piece),
				c.def.id
			).toBe(true);
			expect(c.strength).toEqual(DEPTH_STRENGTH[placement.tier]);
		}
		expect(witch(session).strength).toEqual({ health: 0.5, damage: 0.5 });
		// A witch on the third depth is at full strength.
		const deep = session['creatures']['creatures'].find(
			(c) => c.def.id === 'witch' && c.strength.health === 1
		);
		expect(deep).toBeDefined();
	});

	it("hits as hard as her depth makes her: the Walk witch's blow is half a deep one's", () => {
		const session = open(1);
		const d = new Diver(session, 'A');
		d.state.headlamp = 0;
		const her = witch(session);
		const [x, y, z] = her.body.position;
		d.put([x, y, z - 1.2], Math.PI);
		const before = d.state.sanity;
		for (let i = 0; i < 120 && d.state.sanity > before - 5; i++) d.hold({}, 1 / 30);
		const hit = d.socket
			.all('tick')
			.flatMap((t) => t.events)
			.find((e) => e.kind === 'playerHit');
		expect(hit && hit.kind === 'playerHit' && hit.amount).toBeCloseTo(
			CREATURES.witch.attack.damage * 0.5,
			0
		);
	});
});
