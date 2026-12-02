import { describe, expect, it, vi } from 'vitest';
import { AFFLICTIONS } from '../src/lib/content/afflictions.ts';
import { QUEST_FLAGS } from '../src/lib/content/quests.ts';
import { RUBBLE_WALLS } from '../src/lib/content/map/walls.ts';
import { carriedCount } from '../src/lib/shared/items/inventory.ts';
import { doorBox, placementLookup } from '../src/lib/shared/map/doors.ts';
import { gridDistances, nearestPoint } from '../src/lib/shared/map/nav.ts';
import { entryPoint } from '../src/lib/shared/map/points.ts';
import { toWorld } from '../src/lib/shared/map/grid.ts';
import type { Vec3 } from '../src/lib/shared/map/types.ts';
import { wallSpots } from '../src/lib/shared/map/walls.ts';
import { HAND } from '../src/lib/shared/player/types.ts';
import { upTo } from '../src/lib/shared/testing/quests.ts';
import type { Session } from './session.ts';
import { Diver, kit, useSessions } from './testing/harness.ts';

/**
 * What Fontaine's quests lock, open and need in the real map (docs/dev/quests.md#what-quests-open):
 * the rooms' own markers, built by scripts/blender/map/quest_markers.py.
 */
const open = useSessions();

function quiet(...args: Parameters<typeof open>): Session {
	const session = open(...args);
	session.admin('x', { kind: 'clearCreatures' });
	return session;
}

/** The room a position is in (its piece). */
function roomAt(session: Session, position: Vec3): string | null {
	const index = placementLookup(session.layout, session.pieces)(position);
	return index === null ? null : session.layout.placements[index].piece;
}

describe("the Family Mausoleum's door", () => {
	/** Before the door, on the Mourners' side, looking at it. */
	function atDoor(session: Session, diver: Diver) {
		const door = session.layout.doors.find((d) => d.piece === 'family-mausoleum')!;
		const back: Vec3 = [Math.sin(door.yaw), 0, Math.cos(door.yaw)];
		diver.put(
			session['freeSpot']([
				door.position[0] + back[0] * 1.3,
				door.position[1] + 0.05,
				door.position[2] + back[2] * 1.3
			])
		);
		diver.hold({}, 0.3);
		const look = diver.lookAt(doorBox(door).center);
		return { door, look };
	}

	it('is locked: only the Mausoleum key opens it, and is used up; it stays open after', () => {
		const keep = vi.fn();
		const session = quiet(1, { onKeep: keep });
		const without = new Diver(session, 'A', kit(['key', 1], ['lockpicks', 1]));
		const { door, look } = atDoor(session, without);
		without.hold({ ...look, interact: true }, 4);
		expect(session['doors'].isOpen(door.id)).toBe(false);
		const keyed = new Diver(session, 'B', kit(['mausoleum-key', 1]));
		const at = atDoor(session, keyed);
		keyed.hold({ ...at.look, interact: true }, 4);
		expect(session['doors'].isOpen(door.id)).toBe(true);
		expect(carriedCount(keyed.state.inventory, 'mausoleum-key')).toBe(0);
		expect(keep).toHaveBeenLastCalledWith({ doors: ['family-mausoleum:door-family'] });
	});
});

describe("the Saints' Crypt's rockfall", () => {
	function rockfall(session: Session) {
		const [spot] = wallSpots(session.layout, 'rubble').filter((s) =>
			s.wall?.startsWith('saints-crypt')
		);
		return spot;
	}

	it('stands in the reliquary crack until a pickaxe breaks it, and stays down', () => {
		const keep = vi.fn();
		const session = quiet(1, { onKeep: keep });
		const spot = rockfall(session);
		expect(spot).toBeDefined();
		const wall = session.layout.walls!.find((w) => w.id === spot.wall)!;
		const out = [spot.position[0] - wall.position[0], spot.position[2] - wall.position[2]];
		const len = Math.hypot(out[0], out[1]);
		const diver = new Diver(session, 'A', kit(['pickaxe', 1]));
		diver.put(
			session['freeSpot']([
				spot.position[0] + (out[0] / len) * 1.1,
				spot.position[1] - 1.3,
				spot.position[2] + (out[1] / len) * 1.1
			])
		);
		diver.hold({}, 0.3);
		const look = diver.lookAt(spot.position);
		diver.hold({ ...look, select: HAND.primary }, 0.3);
		diver.hold({ ...look, interact: true }, RUBBLE_WALLS.seconds + 0.5);
		expect(session.world.openDoors.has(spot.wall!)).toBe(true);
		expect(keep).toHaveBeenLastCalledWith({ walls: [spot.wall] });
		// Down for the host's next expedition too.
		const again = quiet(2);
		again.remember({ ropes: { pitons: [], tied: [] }, doors: [], marks: [], walls: [spot.wall!] });
		expect(again.world.openDoors.has(spot.wall!)).toBe(true);
	}, 60_000);

	it('a charge set beside it brings it down too', () => {
		const session = quiet(1);
		const spot = rockfall(session);
		expect(session.systems.walls.blast(spot.position, 3, null)).toBe(spot.wall);
		expect(session.world.openDoors.has(spot.wall!)).toBe(true);
	});
});

describe('what the quests open', () => {
	const chuteRope = (session: Session) =>
		session.world.ropes.find((rope) => roomAt(session, rope.top) === 'charnel-house');

	it("the Bone Chute's rope and the Hoist Shaft's way out are there only with their quests done", () => {
		const before = quiet(1);
		expect(chuteRope(before)).toBeUndefined();
		const ways = before.world.extracts.length;
		const after = quiet(1);
		after.questTasks([], [QUEST_FLAGS.boneChute, QUEST_FLAGS.hoistShaft]);
		expect(after.layout.flags).toEqual([QUEST_FLAGS.boneChute, QUEST_FLAGS.hoistShaft].sort());
		const rope = chuteRope(after)!;
		expect(rope).toBeDefined();
		// It hangs down into the Sorting Vault.
		expect(roomAt(after, [rope.top[0], rope.bottom + 0.5, rope.top[2]])).toBe('sorting-vault');
		expect(after.world.extracts.length).toBe(ways + 1);
		expect(after.world.extracts.some((p) => roomAt(after, p) === 'hoist-shaft')).toBe(true);
	});

	it('depth 3 can be reached on day one, by the Bone Well stair, with nothing done', () => {
		const session = quiet(1);
		const nav = session['nav'];
		const sewer = new Set(
			session.layout.doors.filter((d) => d.piece === 'sewer').map((door) => door.id)
		);
		// The Storeroom door unlocked (day one), every other door as it is.
		nav.closed = new Set([...nav.closed].filter((id) => !sewer.has(id)));
		const start = nearestPoint(nav, entryPoint(session.world, session.layout, session.pieces));
		expect(start).toBeGreaterThanOrEqual(0);
		const distance = gridDistances(nav, [start]);
		const quarry = session.layout.placements.findIndex((p) => p.piece === 'quarry-gallery');
		const at = placementLookup(session.layout, session.pieces);
		const reached = nav.points.some(
			(p, i) => distance[i] !== undefined && at(p.position) === quarry
		);
		expect(reached).toBe(true);
	});
});

describe('the rite at a rite site', () => {
	it('summons Absalom at the Lower Chapel, and putting him down resolves it for the one sent', () => {
		const session = quiet(1, {}, 'absalom', { awake: true });
		const rite = AFFLICTIONS.absalom.rite;
		const stacks = rite.requirements.map((r): [string, number] => [r.item, r.count]);
		const diver = new Diver(session, 'A', kit(...stacks));
		session.systems.quests.set(diver.player, { record: upTo('last-procession'), resolved: [] });
		const chapel = session.layout.placements.find((p) => p.piece === 'lower-chapel')!;
		const site = toWorld(chapel, session.pieces['lower-chapel'].rites[0]);
		diver.put(session['freeSpot']([site[0] + 1, site[1] + 0.05, site[2]]));
		diver.hold({}, 0.3);
		diver.hold({ interact: true }, rite.seconds + 0.5);
		expect(session['rite'].performed).toBe(true);
		const tick = diver.socket.last('tick')!;
		expect(tick.affliction.manifestation).not.toBeNull();
		// Everything the rite needed is used up.
		for (const { item } of rite.requirements)
			expect(carriedCount(diver.state.inventory, item)).toBe(0);
		session.admin(diver.id, { kind: 'banish' });
		diver.hold({}, 0.2);
		expect(session['rite'].resolved).toBe(true);
		expect(
			session.systems.quests.of(diver.player)!.record.quests['last-procession'].counts
		).toEqual([1]);
	}, 60_000);
});
