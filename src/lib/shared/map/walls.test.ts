import { describe, expect, it } from 'vitest';
import { FALSE_WALLS } from '../../content/map/walls.ts';
import { realMap, standTestWalls } from '../testing/maps.ts';
import { buildCollisionWorld, openDoor, segmentHit } from './collision.ts';
import { MAP_PIECES } from './fixed.ts';
import type { MapLayout, PieceDef, Vec3 } from './types.ts';
import { prySpots, wallSpots } from './walls.ts';

/** The fixed map with the test walls stood in the Parish Walk (no room has one yet). */
function walled(): { layout: MapLayout; pieces: Record<string, PieceDef>; foot: Vec3 } {
	const layout = realMap(1);
	const pieces = { ...MAP_PIECES };
	standTestWalls(layout, pieces);
	const walk = layout.placements.find((p) => p.piece === 'parish-walk')!.position;
	return { layout, pieces, foot: [walk[0], walk[1], walk[2] + 8] };
}

describe('walls in an opening', () => {
	it('only a false wall is somewhere to try a crowbar; rubble and webs have their own ways', () => {
		const { layout } = walled();
		expect(prySpots(layout).map((s) => s.wall)).toEqual(['false-1']);
		// The test's, and the Saints' Crypt's rockfall (the room's own).
		expect(wallSpots(layout, 'rubble').map((s) => s.wall)).toEqual([
			'saints-crypt:wall-rubble-0',
			'rubble-1'
		]);
		expect(wallSpots(layout, 'web').map((s) => s.wall)).toEqual(['web-1', 'web-2']);
	});

	it('is looked at on its face, chest high, in front of where it stands', () => {
		const { layout, foot } = walled();
		const [spot] = prySpots(layout);
		expect(spot.position[0]).toBeCloseTo(foot[0]);
		expect(spot.position[1]).toBeCloseTo(foot[1] + FALSE_WALLS.height);
		expect(spot.position[2]).toBeCloseTo(foot[2] + FALSE_WALLS.depth);
	});

	it('stands solid in the way until it is opened', () => {
		const { layout, pieces } = walled();
		const world = buildCollisionWorld(layout, pieces);
		const [spot] = prySpots(layout);
		// From a step in front of its face to a step behind it.
		const near: Vec3 = [spot.position[0], spot.position[1], spot.position[2] + 1];
		const far: Vec3 = [spot.position[0], spot.position[1], spot.position[2] - 1.5];
		expect(segmentHit(world, near, far)).not.toBeNull();
		openDoor(world, 'false-1');
		expect(segmentHit(world, near, far)).toBeNull();
	});
});
