import { describe, expect, it } from 'vitest';
import { DOORS } from '../../content/doors.ts';
import { realMap, realWorld } from '../testing/maps.ts';
import { openDoor, segmentHit } from './collision.ts';
import { doorBox, lookedAtDoor, tierLookup } from './doors.ts';
import { MAP_PIECES } from './fixed.ts';
import { spawnPoint } from './points.ts';
import type { Vec3 } from './types.ts';

const map = realMap(1);
/** The Sewer's plain door (the other is locked: it takes the Storeroom's key). */
const plain = map.doors.findIndex((door) => !door.key);

/** An eye on the room side of a door, `back` metres out, and the unit look at its middle. */
function before(index: number, back: number): { eye: Vec3; look: Vec3 } {
	const door = map.doors[index];
	const { center } = doorBox(door);
	const eye: Vec3 = [
		center[0] - Math.sin(door.yaw) * back,
		center[1] + 0.3,
		center[2] - Math.cos(door.yaw) * back
	];
	const to: Vec3 = [center[0] - eye[0], center[1] - eye[1], center[2] - eye[2]];
	const d = Math.hypot(...to);
	return { eye, look: [to[0] / d, to[1] / d, to[2] / d] };
}

describe('doors', () => {
	it('stand where their rooms put them: the way in has two, the Family Mausoleum one', () => {
		expect(map.doors.map((d) => d.piece)).toEqual(['sewer', 'sewer', 'family-mausoleum']);
		expect(map.doors.find((d) => d.piece === 'family-mausoleum')?.key).toBe('mausoleum-key');
		expect(plain).toBeGreaterThanOrEqual(0);
	});

	it('are looked at from the room side within reach, and not once open', () => {
		const world = realWorld(map);
		const id = map.doors[plain].id;
		const near = before(plain, 1.2);
		const shut = () => false;
		expect(lookedAtDoor(world, near.eye, near.look, map.doors, shut)?.id).toBe(id);
		const far = before(plain, DOORS.reach + 1);
		expect(lookedAtDoor(world, far.eye, far.look, map.doors, shut)).toBeNull();
		expect(lookedAtDoor(world, near.eye, near.look, map.doors, () => true)).toBeNull();
	});

	it('block the doorway until opened', () => {
		const world = realWorld(map);
		const { eye, look } = before(plain, 1.2);
		const past: Vec3 = [eye[0] + look[0] * 3, eye[1], eye[2] + look[2] * 3];
		expect(segmentHit(world, eye, past)).not.toBeNull();
		openDoor(world, map.doors[plain].id);
		expect(segmentHit(world, eye, past)).toBeNull();
	});
});

describe('tierLookup', () => {
	it('tells the depth a place is on by the room it is in, null outside the map', () => {
		const tierOf = tierLookup(map, MAP_PIECES);
		expect(tierOf(spawnPoint(map, MAP_PIECES).position)).toBe(0);
		for (const placement of map.placements.filter((p) => MAP_PIECES[p.piece]?.spawns.length)) {
			const spawn = MAP_PIECES[placement.piece].spawns[0];
			const at: Vec3 = [
				placement.position[0] + spawn[0],
				placement.position[1] + spawn[1] + 0.1,
				placement.position[2] + spawn[2]
			];
			if (placement.rotation === 0) expect(tierOf(at), placement.piece).toBe(placement.tier);
		}
		expect(tierOf([9999, 0, 9999])).toBeNull();
	});
});
