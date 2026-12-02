import { describe, expect, it, vi } from 'vitest';
import { TASKS } from '../../src/lib/content/tasks.ts';
import { doorBox } from '../../src/lib/shared/map/doors.ts';
import { inFront } from '../../src/lib/shared/map/points.ts';
import type { TaskPlacement, Vec3 } from '../../src/lib/shared/map/types.ts';
import { taskCentre } from '../../src/lib/shared/quests/tasks.ts';
import type { QuestRecord } from '../../src/lib/shared/quests/types.ts';
import { upTo } from '../../src/lib/shared/testing/quests.ts';
import type { Session } from '../session.ts';
import { standTestQuestDoor, TEST_QUEST_FLAG } from '../../src/lib/shared/testing/maps.ts';
import { Diver, useSessions } from '../testing/harness.ts';

/** Room tasks and quest doors (docs/dev/quests.md). */

// A quest door of the tests' own, in the Parish Walk.

const open = useSessions({ edit: (layout) => standTestQuestDoor(layout) });

function quiet(): Session {
	const session = open(1);
	session.admin('x', { kind: 'clearCreatures' });
	return session;
}

function questing(session: Session, name: string, record: QuestRecord | null): Diver {
	const diver = new Diver(session, name);
	session.systems.quests.set(diver.player, record ? { record, resolved: [] } : null);
	return diver;
}

/** Stand a step from a task's object, looking at it. */
function facing(
	session: Session,
	diver: Diver,
	task: TaskPlacement
): { yaw: number; pitch: number } {
	diver.put(session['freeSpot'](inFront(task)));
	diver.hold({}, 0.3);
	const look = diver.lookAt(taskCentre(task));
	diver.state.yaw = look.yaw;
	diver.state.pitch = look.pitch;
	return look;
}

describe('room tasks', () => {
	it("the party's tasks put their rooms and objects in the map, even a rare room", () => {
		const session = quiet();
		session.questTasks(['bricked-niche', 'carters-bell']);
		const placed = session.layout.tasks!.map((t) => t.id).sort();
		expect(placed).toEqual(['bricked-niche', 'carters-bell']);
		expect(session.layout.placements.some((p) => p.piece === 'saints-crypt')).toBe(true);
	});

	it('held on, it is loud the whole time; done, it yields its thing and counts for everyone', () => {
		const session = quiet();
		session.questTasks(['mausoleum-ledger']);
		const a = questing(session, 'A', upTo('familys-request'));
		const b = questing(session, 'B', upTo('familys-request'));
		const task = session.layout.tasks![0];
		const look = facing(session, a, task);
		const hear = vi.spyOn(session['creatures'], 'hear');
		a.hold({ ...look, interact: true }, TASKS['mausoleum-ledger'].seconds / 2);
		expect(a.state.tasking).toBeGreaterThan(0);
		expect(hear.mock.calls.length).toBeGreaterThanOrEqual(3);
		// Letting go starts it over.
		a.hold(look, 0.1);
		expect(a.state.tasking).toBe(0);
		a.hold({ ...look, interact: true }, TASKS['mausoleum-ledger'].seconds + 0.3);
		expect(a.socket.all('tick').some((t) => t.tasks.includes('mausoleum-ledger'))).toBe(true);
		for (const diver of [a, b]) {
			expect(
				session.systems.quests.of(diver.player)!.record.quests['familys-request'].counts
			).toEqual([1]);
		}
		expect(session['items'].snapshots().some((i) => i.item === 'carters-ledger')).toBe(true);
		// Done is done: holding on again does nothing.
		a.hold({ ...look, interact: true }, 1);
		expect(a.state.tasking).toBe(0);
	});
});

describe('quest doors', () => {
	const door = (session: Session) => session.layout.doors.find((d) => d.id === 'test-quest-door')!;

	/** On the near side of the door, a little back, looking at it. */
	function atDoor(session: Session, diver: Diver) {
		const at = door(session);
		const out: Vec3 = [-Math.sin(at.yaw), 0, -Math.cos(at.yaw)];
		diver.put(
			session['freeSpot']([
				at.position[0] + out[0] * 1.3,
				at.position[1] + 0.05,
				at.position[2] + out[2] * 1.3
			])
		);
		diver.hold({}, 0.3);
		const look = diver.lookAt(doorBox(at).center);
		diver.state.yaw = look.yaw;
		diver.state.pitch = look.pitch;
		return look;
	}

	it('is barred for a party without its quest done: it only rattles', () => {
		const session = quiet();
		const diver = new Diver(session);
		expect(session['doors'].isBarred(door(session).id)).toBe(true);
		const look = atDoor(session, diver);
		diver.hold({ ...look, interact: true }, 3);
		expect(session['doors'].isOpen(door(session).id)).toBe(false);
		const rattles = diver.socket
			.all('tick')
			.flatMap((t) => t.events)
			.filter((e) => e.kind === 'doorRattle');
		expect(rattles).toHaveLength(1);
	});

	it('opens for a party with someone who has its flag, and is kept open', () => {
		const keep = vi.fn();
		const session = open(1, { onKeep: keep });
		session.admin('x', { kind: 'clearCreatures' });
		session.questTasks([], [TEST_QUEST_FLAG]);
		expect(session.layout.flags).toEqual([TEST_QUEST_FLAG]);
		expect(session['doors'].isBarred(door(session).id)).toBe(false);
		const diver = new Diver(session);
		const look = atDoor(session, diver);
		diver.hold({ ...look, interact: true }, 4);
		expect(session['doors'].isOpen(door(session).id)).toBe(true);
		expect(keep).toHaveBeenLastCalledWith({ doors: ['parish-walk:test-quest-door'] });
	});
});
