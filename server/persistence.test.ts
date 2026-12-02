import { describe, expect, it, vi } from 'vitest';
import { MARKS } from '../src/lib/content/marks.ts';
import type { Kept, KeptMark } from '../src/lib/shared/items/types.ts';
import { doorBox } from '../src/lib/shared/map/doors.ts';
import type { Vec3 } from '../src/lib/shared/map/types.ts';
import type { Session } from './session.ts';
import { doorKey } from './systems/doors.ts';
import { Diver, kit, useSessions } from './testing/harness.ts';

const open = useSessions();

/** Nothing kept yet. */
const none = (): Kept => ({ ropes: { pitons: [], tied: [] }, doors: [], marks: [], walls: [] });

/** The Sewer's locked door (it takes a key), and a diver with one, before it and looking at it. */
function atLockedDoor(session: Session, diver: Diver) {
	const door = session.layout.doors.find((d) => d.key)!;
	const out: Vec3 = [-Math.sin(door.yaw), 0, -Math.cos(door.yaw)];
	diver.put(
		session['freeSpot']([
			door.position[0] + out[0] * 1.3,
			door.position[1] + 0.05,
			door.position[2] + out[2] * 1.3
		])
	);
	diver.hold({}, 0.3);
	const look = diver.lookAt(doorBox(door).center);
	diver.state.yaw = look.yaw;
	diver.state.pitch = look.pitch;
	return { door, look };
}

describe('the catacombs remember the locked doors opened', () => {
	it('keeps a locked door unlocked: open again on the next expedition', () => {
		const keep = vi.fn<(part: Partial<Kept>) => void>();
		const first = open(1, { onKeep: keep });
		const diver = new Diver(first, 'A', kit(['key']));
		first.admin(diver.id, { kind: 'clearCreatures' });
		const { door, look } = atLockedDoor(first, diver);
		diver.hold({ ...look, interact: true }, 4);
		expect(first['doors'].isOpen(door.id)).toBe(true);
		const doors = keep.mock.calls
			.map(([part]) => part.doors)
			.filter(Boolean)
			.at(-1)!;
		expect(doors).toEqual([doorKey(door)]);
		expect(doorKey(door)).toBe('sewer:door-0');

		// The host goes down again: it stands open, no key needed.
		const again = open(2);
		again.remember({ ...none(), doors });
		const next = new Diver(again, 'B');
		next.hold({}, 0.1);
		expect(next.socket.last('tick')!.doors).toContain(door.id);
	}, 60_000); // two whole expeditions

	it('does not keep a door that was never locked, nor one an admin opened', () => {
		const keep = vi.fn<(part: Partial<Kept>) => void>();
		const session = open(1, { onKeep: keep });
		const diver = new Diver(session, 'A');
		session.admin(diver.id, { kind: 'openDoors' });
		expect(keep).not.toHaveBeenCalled();
		session.admin(diver.id, { kind: 'forgetDoors' });
		expect(keep).toHaveBeenLastCalledWith({ doors: [] });
	});
});

describe('the catacombs remember chalk marks', () => {
	function mark(i: number, owner = 'explorer-A'): KeptMark {
		return {
			symbol: 'up',
			position: [i, 0, 0],
			normal: [0, 0, 1],
			up: [0, 1, 0],
			owner,
			name: owner === 'explorer-A' ? 'A' : 'B'
		};
	}

	it('puts the newest back, and they are their drawer’s again to rub out', () => {
		const session = open(1);
		const kept = Array.from({ length: MARKS.kept + 5 }, (_, i) =>
			mark(i, i % 2 ? 'other' : 'explorer-A')
		);
		session.remember({ ...none(), marks: kept });
		const diver = new Diver(session, 'A');
		const marks = diver.socket.last('marks')!.marks;
		expect(marks).toHaveLength(MARKS.kept);
		expect(marks[0].position[0]).toBe(5);
		const mine = marks.filter((m) => m.by === diver.id);
		expect(mine.length).toBe(marks.filter((m) => m.name === 'A').length);
		expect(marks.filter((m) => m.name === 'B').every((m) => m.by === '')).toBe(true);
		// Kept again as the same explorers' marks.
		expect(session.systems.marks.kept().map((m) => m.owner)).toEqual(
			kept.slice(5).map((m) => m.owner)
		);
	});

	it('admin clearing the marks clears them from the catacombs too', () => {
		const keep = vi.fn<(part: Partial<Kept>) => void>();
		const session = open(1, { onKeep: keep });
		session.remember({ ...none(), marks: [mark(0)] });
		const diver = new Diver(session, 'A');
		session.admin(diver.id, { kind: 'clearMarks' });
		expect(keep).toHaveBeenLastCalledWith({ marks: [] });
	});
});

describe('the Storeroom’s body and its key', () => {
	/** The lootable in the Sewer's room that always holds its locked door's key. */
	const keyBody = (session: Session) =>
		session.layout.crates.find((c) => c.piece === 'sewer' && c.holds === 'key');

	it('lies there while the door is locked, and is gone once it is kept unlocked', () => {
		const locked = open(1);
		expect(keyBody(locked)).toBeDefined();

		const unlocked = open(1);
		const door = unlocked.layout.doors.find((d) => d.key)!;
		unlocked.remember({ ...none(), doors: [doorKey(door)] });
		expect(keyBody(unlocked)).toBeUndefined();
		const diver = new Diver(unlocked, 'A');
		diver.hold({}, 0.1);
		expect(diver.socket.last('tick')!.doors).toContain(door.id);
		// Not in the map the client is sent, nor in what it collides with.
		expect(diver.socket.last('welcome')!.layout.crates.some((c) => c.holds === 'key')).toBe(false);
	}, 60_000);
});
