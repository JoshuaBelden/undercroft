import { FALSE_WALLS } from '../../content/map/walls.ts';
import { segmentHit, type CollisionWorld } from './collision.ts';
import { EDGE_DIR, rotateEdge } from './grid.ts';
import type { Edge, MapLayout, Vec3, WallPlacement } from './types.ts';

/**
 * Walls standing in an opening (`layout.walls`, docs/dev/world.md#walls): a false wall a crowbar
 * brings down, rubble a pickaxe breaks, a web torn or cut or burned. What is shared between client
 * and server: where each is looked at, and which one a player is looking at.
 */

/** A wall at the end of a dead end, where a crowbar can be tried. */
export interface PrySpot {
	/** The point on the wall that is looked at, world space. */
	position: Vec3;
	/** The false wall it is, or null for solid rock. */
	wall: string | null;
}

/**
 * Every wall a crowbar can be tried on: each false wall in the map (`layout.walls` with no kind).
 * Shared, so the client prompts for exactly what the server pries.
 */
export function prySpots(layout: MapLayout): PrySpot[] {
	return (layout.walls ?? []).filter((wall) => !wall.kind).map((wall) => wallSpot(wall));
}

/** Where a wall (a cap standing in an opening) is looked at: on its face, about chest high. */
function wallSpot(wall: WallPlacement): PrySpot {
	// A room's wall: on the face it looks out of (toward whoever meets it), chest high.
	if (wall.size) {
		const yaw = wall.yaw ?? 0;
		const out = wall.size[2] / 2;
		const [x, y, z] = wall.position;
		return {
			position: [
				x - Math.sin(yaw) * out,
				y + Math.min(FALSE_WALLS.height, wall.size[1] * 0.6),
				z - Math.cos(yaw) * out
			],
			wall: wall.id
		};
	}
	const edge = rotateEdge('n', wall.rotation) as Edge;
	const [ex, ez] = EDGE_DIR[edge];
	const [x, y, z] = wall.position;
	return {
		position: [x - ex * FALSE_WALLS.depth, y + FALSE_WALLS.height, z - ez * FALSE_WALLS.depth],
		wall: wall.id
	};
}

/** The point looked at on each wall of a kind (rubble, webs): where it is broken or cut. */
export function wallSpots(layout: MapLayout, kind: 'rubble' | 'web'): PrySpot[] {
	return (layout.walls ?? []).filter((wall) => wall.kind === kind).map((wall) => wallSpot(wall));
}

/**
 * The dead-end wall a player is looking at within reach (`FALSE_WALLS.reach`, `angle`), or null.
 * The point is on the rock face, so the line to it may end in the wall it is on.
 */
export function lookedAtPrySpot<T extends PrySpot>(
	world: CollisionWorld,
	eye: Vec3,
	look: Vec3,
	spots: Iterable<T>
): T | null {
	let best: T | null = null;
	let bestScore = Infinity;
	for (const spot of spots) {
		const to: Vec3 = [
			spot.position[0] - eye[0],
			spot.position[1] - eye[1],
			spot.position[2] - eye[2]
		];
		const d = Math.hypot(to[0], to[1], to[2]);
		if (d > FALSE_WALLS.reach + 0.6) continue;
		const along = (to[0] * look[0] + to[1] * look[1] + to[2] * look[2]) / Math.max(d, 1e-6);
		const angle = Math.acos(Math.min(1, Math.max(-1, along)));
		if (angle > FALSE_WALLS.angle) continue;
		const t = segmentHit(world, eye, spot.position);
		if (t !== null && (1 - t) * d > 0.8) continue;
		const score = angle + d * 0.1;
		if (score < bestScore) {
			best = spot;
			bestScore = score;
		}
	}
	return best;
}
