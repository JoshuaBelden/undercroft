import { buildCollisionWorld, type CollisionWorld } from '../map/collision.ts';
import { fixedLayout, MAP_PIECES } from '../map/fixed.ts';
import type { ColliderBox, MapLayout, PieceDef, Vec3, VolumeBox } from '../map/types.ts';

/**
 * Test fixtures (only imported by *.test.ts files). The real map is laid out the way the server
 * lays it out (server/session.ts), so tests cover the real rooms.
 */

/** The fixed map the way the server makes it: its rooms, a lootable at every marker. */
export function realMap(seed: number): MapLayout {
	return fixedLayout(seed);
}

export function realWorld(layout: MapLayout): CollisionWorld {
	return buildCollisionWorld(layout, MAP_PIECES);
}

/**
 * A wall for tests (`layout.walls`: no room has one yet): a slab of stone 2.4 m wide and 2.6 m
 * high, its face `FALSE_WALLS.depth` (0.25 m) in front of where it stands, to the south when it
 * isn't turned. Stood up with `standWall`.
 */
export const TEST_WALL: PieceDef = {
	name: 'test-wall',
	url: '',
	bytes: 0,
	footprint: [1, 1],
	levels: 1,
	sockets: [],
	spawns: [],
	creatures: [],
	extracts: [],
	rites: [],
	crates: [],
	doors: [],
	rubble: [],
	ropes: [],
	anchors: [],
	candles: [],
	colliders: [box([0, 1.3, 0], [2.4, 2.6, 0.5])],
	volumes: [],
	triangles: 0
};

/**
 * Stand a wall in the map (a false wall, or rubble, or a web), for a session's `edit` (or any
 * layout and its pieces): at `position` (its foot), facing south turned `rotation` quarter turns.
 */
export function standWall(
	layout: MapLayout,
	pieces: Record<string, PieceDef>,
	wall: { id: string; position: Vec3; rotation?: number; kind?: 'rubble' | 'web' }
): void {
	pieces[TEST_WALL.name] = TEST_WALL;
	(layout.walls ??= []).push({
		id: wall.id,
		piece: TEST_WALL.name,
		position: wall.position,
		rotation: wall.rotation ?? 0,
		tier: 0,
		...(wall.kind && { kind: wall.kind })
	});
}

/** An axis-aligned collider: centre and size in metres. */
export function box(center: Vec3, size: Vec3): ColliderBox {
	return { center, halfExtents: [size[0] / 2, size[1] / 2, size[2] / 2], rotation: [0, 0, 0, 1] };
}

/** A hand-built world: these colliders (and volumes, like water) as one piece placed at the origin. */
export function worldOf(colliders: ColliderBox[], volumes: VolumeBox[] = []): CollisionWorld {
	const piece: PieceDef = {
		name: 'test',
		url: '',
		bytes: 0,
		footprint: [1, 1],
		levels: 1,
		sockets: [],
		spawns: [],
		creatures: [],
		extracts: [],
		rites: [],
		crates: [],
		doors: [],
		rubble: [],
		ropes: [],
		anchors: [],
		candles: [],
		colliders,
		volumes,
		triangles: 0
	};
	const layout: MapLayout = {
		seed: 0,
		affliction: null,
		placements: [{ piece: 'test', position: [0, 0, 0], rotation: 0, tier: 0 }],
		crates: [],
		doors: []
	};
	return buildCollisionWorld(layout, { test: piece });
}

/** A gameplay volume (water, squeeze) over this box. */
export function volume(kind: string, center: Vec3, size: Vec3): VolumeBox {
	return { kind, ...box(center, size) };
}

/** A 20 x 20 m floor slab whose top is at y = 0. */
export const FLOOR = box([0, -0.25, 0], [20, 0.5, 20]);

/**
 * The walls tests stand in the fixed map (`edit`): in the Parish Walk, a step apart across it, 8 m
 * down from its entrance, a false wall (`false-1`), rubble (`rubble-1`) and a web (`web-1`), and a
 * second web (`web-2`) beyond the first.
 */
export function standTestWalls(layout: MapLayout, pieces: Record<string, PieceDef>): void {
	const walk = layout.placements.find((p) => p.piece === 'parish-walk')!.position;
	const foot: Vec3 = [walk[0], walk[1], walk[2] + 8];
	standWall(layout, pieces, { id: 'false-1', position: foot });
	standWall(layout, pieces, {
		id: 'rubble-1',
		position: [foot[0] + 3, foot[1], foot[2]],
		kind: 'rubble'
	});
	standWall(layout, pieces, {
		id: 'web-1',
		position: [foot[0] - 3, foot[1], foot[2]],
		kind: 'web'
	});
	standWall(layout, pieces, {
		id: 'web-2',
		position: [foot[0] - 6, foot[1], foot[2]],
		kind: 'web'
	});
}

/**
 * A locked iron gate tests stand in the fixed map (`edit`; no room has one yet): `test-gate`,
 * across the Parish Walk 14 m down from its entrance, its antechamber side to the south.
 */
export function standTestGate(layout: MapLayout): void {
	const walk = layout.placements.find((p) => p.piece === 'parish-walk')!.position;
	layout.doors.push({
		id: 'test-gate',
		piece: 'parish-walk',
		position: [walk[0], walk[1], walk[2] + 14],
		yaw: 0,
		tier: 0,
		kind: 'gate'
	});
}

/** The quest flag of the tests' quest door (`standTestQuestDoor`). */
export const TEST_QUEST_FLAG = 'quest.test-door';

/**
 * A quest door tests stand in the fixed map (`edit`): `test-quest-door`, across the Parish Walk
 * 20 m down from its entrance, barred unless the party has `TEST_QUEST_FLAG`.
 */
export function standTestQuestDoor(layout: MapLayout): void {
	const walk = layout.placements.find((p) => p.piece === 'parish-walk')!.position;
	layout.doors.push({
		id: 'test-quest-door',
		piece: 'parish-walk',
		position: [walk[0], walk[1], walk[2] + 20],
		yaw: 0,
		tier: 0,
		marker: 'test-quest-door',
		quest: TEST_QUEST_FLAG
	});
}

/**
 * A rite site tests stand in the fixed map (`edit`, until the rooms have theirs): a `rite-*` marker
 * in the Parish Walk, 6 m down from its entrance. Takes a copy of the pieces (the session's).
 */
export function standTestRiteSite(layout: MapLayout, pieces: Record<string, PieceDef>): void {
	const walk = pieces['parish-walk'];
	pieces['parish-walk'] = { ...walk, rites: [...walk.rites, [0, 0, 6]] };
}
