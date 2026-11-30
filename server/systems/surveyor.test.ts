import { describe, expect, it } from 'vitest';
import { segmentBlocked } from '../../src/lib/shared/map/collision.ts';
import type { Vec3 } from '../../src/lib/shared/map/types.ts';
import type { Session } from '../session.ts';
import { Diver, kit, useSessions } from '../testing/harness.ts';

const SEED = 1;
// On a generated map: the fixed map has no room for what these test yet (docs/dev/fixed-map.md#tests).
const open = useSessions({ generated: true });

/** The surveyor: there is always exactly one. */
function surveyor(session: Session) {
	const all = session['creatures'].friendlies();
	expect(all).toHaveLength(1);
	return all[0];
}

/** Stand the diver a couple of metres from him, in clear sight, looking at his chest. */
function faceHim(session: Session, diver: Diver) {
	const him = surveyor(session);
	const p = him.position;
	const spot = session['nav'].points.find((n) => {
		const q = n.position;
		const d = Math.hypot(q[0] - p[0], q[2] - p[2]);
		return (
			d > 1.4 &&
			d < 2 &&
			Math.abs(q[1] - p[1]) < 0.3 &&
			n.clearance === 'stand' &&
			!segmentBlocked(session['world'], [q[0], q[1] + 1.4, q[2]], [p[0], p[1] + 1, p[2]])
		);
	});
	expect(spot).toBeDefined();
	diver.put(spot!.position);
	const chest: Vec3 = [p[0], p[1] + 1, p[2]];
	return diver.lookAt(chest);
}

describe('the surveyor', () => {
	it('shares where he has been with whoever holds interact on him, once', () => {
		const session = open(SEED);
		const diver = new Diver(session, 'A', kit(['notebook']));
		diver.state.flags.godMode = true;
		diver.descend();
		const look = faceHim(session, diver);
		// He stops and turns to them; give him a moment.
		diver.hold(look, 0.5);
		diver.hold({ ...faceHim(session, diver), interact: true }, 2);
		const events = () => diver.socket.all('tick').flatMap((t) => t.events);
		const shared = events().filter((e) => e.kind === 'surveyorMap');
		expect(shared).toHaveLength(1);
		// A generated map has no floor plan to draw in: what his map draws into a sketchbook is
		// tested on the fixed map (server/survey.test.ts, `reveal`).
		// Once only.
		diver.hold({ interact: false }, 0.2);
		diver.hold({ ...faceHim(session, diver), interact: true }, 2);
		expect(events().filter((e) => e.kind === 'surveyorMap')).toHaveLength(1);
		expect(diver.state.consulting).toBe(0);
	});

	it("can't be hurt: no hit body, and damage does nothing", () => {
		const session = open(SEED);
		const him = surveyor(session);
		const creatures = session['creatures'];
		expect(creatures.hitBodies().some((b) => b.id === him.id)).toBe(false);
		expect(creatures.damage(him.id, 1000, null)).toBe(false);
		creatures.killAll();
		expect(creatures.friendlies()).toHaveLength(1);
	});
});
