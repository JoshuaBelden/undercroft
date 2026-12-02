import { DOOR_TYPES, DOORS, GATES } from '../../content/doors.ts';
import { LOOTABLES } from '../../content/lootables.ts';
import { toWorld } from './grid.ts';
import type { ColliderBox, MapLayout, PieceDef, Quat, Vec3 } from './types.ts';
import { CLIMB } from '../../content/player/movement.ts';
import { ANCHOR } from '../../content/rope.ts';

/**
 * World collision built from each piece's oriented collision boxes (`col-*` in Blender).
 * Pure math with no Three.js dependency so the server and client run identical code.
 * See docs/dev/player.md.
 */

export interface WorldBox {
	center: Vec3;
	half: Vec3;
	/** Unit axes of the box in world space. */
	axes: [Vec3, Vec3, Vec3];
	/** A door's box (its id): solid only while the door is shut. */
	door?: string;
}

export interface WorldVolume extends WorldBox {
	kind: string;
}

/**
 * A rope players climb, straight down from `top` to `bottom`: the floor, or (`hangsFree`) the
 * lowest a climber's feet get on it. See docs/dev/rope.md.
 */
export interface RopeLine {
	/** `map-<n>` for the map's own ropes; the server's id for one a player tied. */
	id: string;
	top: Vec3;
	/** World y of its foot: the floor, or where a climber's feet are at its end. */
	bottom: number;
	/**
	 * It ends in the air above the floor (the start room's rope): climbing down off the end is a
	 * drop, and it can't be grabbed from the floor below.
	 */
	hangsFree?: boolean;
	/** An extraction rope: a climber whose feet get this high (world y) is out of the catacomb. */
	exitY?: number;
	/** Where a climber steps off at the top (a ledge), and from where they can get on it there. */
	landing?: Vec3;
	/**
	 * A rope tied at an anchor is drawn from its knot on the post, along the ledge to the lip and
	 * down from there; `top` stays where a climber's hands reach to (see Anchor).
	 */
	knot?: Vec3;
	lip?: Vec3;
	/** A ladder in the room's model, climbed as a rope: nothing to draw (RopeMarker.ladder). */
	ladder?: boolean;
}

/**
 * Where a rope can be tied down a drop. `top` is where it hangs from (out over the lip), `landing`
 * where you stand to tie it and step off it at the top, `bottom` the floor below. See docs/dev/rope.md.
 */
export interface Anchor {
	/** `anchor-<n>`, in the order the map lists them. */
	id: string;
	/** The tie point on the ledge floor. */
	position: Vec3;
	top: Vec3;
	landing: Vec3;
	/** Where the rope is knotted round the post, and where it goes over the edge (drawing only). */
	knot: Vec3;
	lip: Vec3;
	/** World y of the floor under the rope; the drop is `top[1] - bottom`. */
	bottom: number;
}

export interface CollisionWorld {
	boxes: WorldBox[];
	volumes: WorldVolume[];
	/** Extraction points (extract-* markers) in world space. */
	extracts: Vec3[];
	/**
	 * The final room's way out, not there yet: it comes down once the Affliction is resolved
	 * (`unsealExtracts`). See docs/dev/rite.md#banishing-it.
	 */
	sealedExtracts: Vec3[];
	/** Ropes to climb: the map's (rope-* markers), and ones players tie at anchors. */
	ropes: RopeLine[];
	/** Where a rope can be tied at the top of a drop (anchor-* markers). */
	anchors: Anchor[];
	/** Spatial hash: bucket key -> indices into `boxes`. */
	grid: Map<string, number[]>;
	/** Doors that have been opened: their boxes no longer count. See `openDoor`. */
	openDoors: Set<string>;
}

export interface Contact {
	/** Unit normal pushing out of the box. */
	normal: Vec3;
	depth: number;
	/** Closest point on the box surface. */
	point: Vec3;
}

const BUCKET = 4;

function rotate(q: Quat, v: Vec3): Vec3 {
	const [x, y, z, w] = q;
	const [vx, vy, vz] = v;
	// v' = v + 2w(q x v) + 2 q x (q x v)
	const tx = 2 * (y * vz - z * vy);
	const ty = 2 * (z * vx - x * vz);
	const tz = 2 * (x * vy - y * vx);
	return [
		vx + w * tx + (y * tz - z * ty),
		vy + w * ty + (z * tx - x * tz),
		vz + w * tz + (x * ty - y * tx)
	];
}

function yawQuat(rotation: number): Quat {
	const half = (rotation * Math.PI) / 4;
	return [0, Math.sin(half), 0, Math.cos(half)];
}

function multiply(a: Quat, b: Quat): Quat {
	const [ax, ay, az, aw] = a;
	const [bx, by, bz, bw] = b;
	return [
		aw * bx + ax * bw + ay * bz - az * by,
		aw * by - ax * bz + ay * bw + az * bx,
		aw * bz + ax * by - ay * bx + az * bw,
		aw * bw - ax * bx - ay * by - az * bz
	];
}

function toWorldBox(box: ColliderBox, placementRotation: number, center: Vec3): WorldBox {
	const q = multiply(yawQuat(placementRotation), box.rotation);
	return {
		center,
		half: box.halfExtents,
		axes: [rotate(q, [1, 0, 0]), rotate(q, [0, 1, 0]), rotate(q, [0, 0, 1])]
	};
}

function bucketKey(x: number, y: number, z: number): string {
	return `${x},${y},${z}`;
}

function aabb(box: WorldBox): [Vec3, Vec3] {
	const ext: Vec3 = [0, 0, 0];
	for (let a = 0; a < 3; a++) {
		for (let i = 0; i < 3; i++) ext[i] += Math.abs(box.axes[a][i]) * box.half[a];
	}
	const [cx, cy, cz] = box.center;
	return [
		[cx - ext[0], cy - ext[1], cz - ext[2]],
		[cx + ext[0], cy + ext[1], cz + ext[2]]
	];
}

export function buildCollisionWorld(
	layout: MapLayout,
	pieces: Record<string, PieceDef>
): CollisionWorld {
	const world: CollisionWorld = {
		boxes: [],
		volumes: [],
		extracts: [],
		sealedExtracts: [],
		ropes: [],
		anchors: [],
		grid: new Map(),
		openDoors: new Set()
	};
	/** Anchors in world space, without their floor below (that needs the boxes, below). */
	const anchors: { position: Vec3; out: [number, number]; knot: Vec3; rope?: number }[] = [];
	// Quest ladders and ways out are there only for a party with their flag (docs/dev/quests.md).
	const flags = new Set(layout.flags ?? []);
	for (const placement of layout.placements) {
		const piece = pieces[placement.piece];
		if (!piece) continue;
		for (const box of piece.colliders) {
			world.boxes.push(toWorldBox(box, placement.rotation, toWorld(placement, box.center)));
		}
		for (const point of piece.extracts) world.extracts.push(toWorld(placement, point));
		for (const { position, quest } of piece.questExtracts ?? []) {
			if (flags.has(quest)) world.extracts.push(toWorld(placement, position));
		}
		for (const rope of piece.ropes) {
			if (rope.quest && !flags.has(rope.quest)) continue;
			const top = toWorld(placement, rope.top);
			world.ropes.push({
				id: `map-${world.ropes.length}`,
				top,
				bottom: top[1] - rope.length,
				...(rope.exit !== undefined && { exitY: top[1] - rope.length + rope.exit }),
				...(rope.ladder && { ladder: true })
			});
		}
		for (const anchor of piece.anchors) {
			const position = toWorld(placement, anchor.position);
			// Its way out over the drop, turned with the piece.
			const ahead = toWorld(placement, [
				anchor.position[0] - Math.sin(anchor.yaw),
				anchor.position[1],
				anchor.position[2] - Math.cos(anchor.yaw)
			]);
			// The post stands to the anchor's side (kit.rope_post): its local -X, ANCHOR.post away.
			const [px, py, pz] = anchor.position;
			const knot = toWorld(placement, [
				px - Math.cos(anchor.yaw) * ANCHOR.post.side,
				py + ANCHOR.post.knot,
				pz + Math.sin(anchor.yaw) * ANCHOR.post.side
			]);
			anchors.push({
				position,
				out: [ahead[0] - position[0], ahead[2] - position[2]],
				knot,
				rope: anchor.rope
			});
		}
		for (const volume of piece.volumes) {
			world.volumes.push({
				kind: volume.kind,
				...toWorldBox(volume, placement.rotation, toWorld(placement, volume.center))
			});
		}
	}
	// Solid lootables (crates, trunks, chests...) are a box each, turned to their yaw. Corpses,
	// bone piles and the like are stepped over.
	for (const crate of layout.crates) {
		const def = LOOTABLES[crate.kind ?? 'crate'];
		if (!def.solid) continue;
		const [w, h, d] = def.size;
		const q: Quat = [0, Math.sin(crate.yaw / 2), 0, Math.cos(crate.yaw / 2)];
		world.boxes.push({
			center: [crate.position[0], crate.position[1] + h / 2, crate.position[2]],
			half: [w / 2, h / 2, d / 2],
			axes: [rotate(q, [1, 0, 0]), rotate(q, [0, 1, 0]), rotate(q, [0, 0, 1])]
		});
	}
	// Doors between levels are solid until opened (openDoor).
	for (const door of layout.doors) {
		// The same box as doorBox (doors.ts), which imports this file.
		const [w, h, d] =
			door.size ??
			(door.type ? DOOR_TYPES[door.type].size : door.kind === 'gate' ? GATES.size : DOORS.size);
		const center: Vec3 = [door.position[0], door.position[1] + h / 2, door.position[2]];
		const half: Vec3 = [w / 2, h / 2, d / 2];
		const q: Quat = [0, Math.sin(door.yaw / 2), 0, Math.cos(door.yaw / 2)];
		world.boxes.push({
			center,
			half,
			axes: [rotate(q, [1, 0, 0]), rotate(q, [0, 1, 0]), rotate(q, [0, 0, 1])],
			door: door.id
		});
	}
	// Walls are solid until brought down: their boxes carry the wall's id, like a door's. A room's
	// is one box of its size; a test's stands its piece's colliders.
	for (const wall of layout.walls ?? []) {
		if (wall.size) {
			const [w, h, d] = wall.size;
			const yaw = wall.yaw ?? 0;
			const q: Quat = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
			world.boxes.push({
				center: [wall.position[0], wall.position[1] + h / 2, wall.position[2]],
				half: [w / 2, h / 2, d / 2],
				axes: [rotate(q, [1, 0, 0]), rotate(q, [0, 1, 0]), rotate(q, [0, 0, 1])],
				door: wall.id
			});
			continue;
		}
		for (const box of pieces[wall.piece]?.colliders ?? []) {
			world.boxes.push({
				...toWorldBox(box, wall.rotation, toWorld(wall, box.center)),
				door: wall.id
			});
		}
	}
	world.boxes.forEach((box, index) => {
		indexBox(world, box, index);
	});
	const tieable: Anchor[] = [];
	for (const { position, out, knot, rope } of anchors) {
		const [ox, oz] = out;
		const top: Vec3 = [
			position[0] + ox * ANCHOR.overhang,
			position[1] + ANCHOR.height,
			position[2] + oz * ANCHOR.overhang
		];
		const landing: Vec3 = [
			position[0] - ox * ANCHOR.stand,
			position[1],
			position[2] - oz * ANCHOR.stand
		];
		const floor = floorHeightAt(
			world,
			top[0],
			top[2],
			position[1] - 0.5,
			position[1] - ANCHOR.deepest
		);
		const lip: Vec3 = [position[0] + ox * ANCHOR.lip, position[1], position[2] + oz * ANCHOR.lip];
		if (rope) {
			// Tied there for good: one of the map's ropes, not a place to tie one.
			const bottom = top[1] - rope;
			world.ropes.push({
				id: `map-${world.ropes.length}`,
				top,
				bottom,
				landing,
				knot,
				lip,
				...(floor !== null && bottom > floor + CLIMB.footClearance && { hangsFree: true })
			});
			continue;
		}
		tieable.push({
			id: `anchor-${tieable.length}`,
			position,
			top,
			landing,
			knot,
			lip,
			bottom: floor ?? position[1]
		});
	}
	world.anchors = tieable;
	return world;
}

/** Put a box in the spatial hash. */
function indexBox(world: CollisionWorld, box: WorldBox, index: number): void {
	const [lo, hi] = aabb(box);
	for (let x = Math.floor(lo[0] / BUCKET); x <= Math.floor(hi[0] / BUCKET); x++) {
		for (let y = Math.floor(lo[1] / BUCKET); y <= Math.floor(hi[1] / BUCKET); y++) {
			for (let z = Math.floor(lo[2] / BUCKET); z <= Math.floor(hi[2] / BUCKET); z++) {
				const key = bucketKey(x, y, z);
				const list = world.grid.get(key);
				if (list) list.push(index);
				else world.grid.set(key, [index]);
			}
		}
	}
}

/** A door opens: its box stops counting (until `closeDoor`). */
export function openDoor(world: CollisionWorld, id: string): void {
	world.openDoors.add(id);
}

/** A door shuts again: solid once more (the final room's, while what the rite summoned is loose). */
export function closeDoor(world: CollisionWorld, id: string): void {
	world.openDoors.delete(id);
}

/** The Affliction was resolved: the final room's way out comes down, and counts from now on. */
export function unsealExtracts(world: CollisionWorld): void {
	world.extracts.push(...world.sealedExtracts);
	world.sealedExtracts = [];
}

/** Boxes whose buckets overlap the given bounds (an opened door's left out). */
export function boxesNear(world: CollisionWorld, lo: Vec3, hi: Vec3): WorldBox[] {
	const seen = new Set<number>();
	const out: WorldBox[] = [];
	for (let x = Math.floor(lo[0] / BUCKET); x <= Math.floor(hi[0] / BUCKET); x++) {
		for (let y = Math.floor(lo[1] / BUCKET); y <= Math.floor(hi[1] / BUCKET); y++) {
			for (let z = Math.floor(lo[2] / BUCKET); z <= Math.floor(hi[2] / BUCKET); z++) {
				for (const index of world.grid.get(bucketKey(x, y, z)) ?? []) {
					if (seen.has(index)) continue;
					seen.add(index);
					const box = world.boxes[index];
					if (box.door && world.openDoors.has(box.door)) continue;
					out.push(box);
				}
			}
		}
	}
	return out;
}

/** Penetration of a sphere into a box, or null if they don't touch. */
export function sphereVsBox(center: Vec3, radius: number, box: WorldBox): Contact | null {
	const d: Vec3 = [center[0] - box.center[0], center[1] - box.center[1], center[2] - box.center[2]];
	const local = box.axes.map((a) => d[0] * a[0] + d[1] * a[1] + d[2] * a[2]);
	const clamped = local.map((v, i) => Math.max(-box.half[i], Math.min(box.half[i], v)));
	const point: Vec3 = [box.center[0], box.center[1], box.center[2]];
	for (let a = 0; a < 3; a++) {
		for (let i = 0; i < 3; i++) point[i] += box.axes[a][i] * clamped[a];
	}
	const delta: Vec3 = [center[0] - point[0], center[1] - point[1], center[2] - point[2]];
	const dist = Math.hypot(delta[0], delta[1], delta[2]);
	if (dist >= radius) return null;
	if (dist > 1e-6) {
		return {
			normal: [delta[0] / dist, delta[1] / dist, delta[2] / dist],
			depth: radius - dist,
			point
		};
	}
	// Centre inside the box: push out along the shallowest axis.
	let best = 0;
	let bestPen = Infinity;
	for (let a = 0; a < 3; a++) {
		const pen = box.half[a] - Math.abs(local[a]);
		if (pen < bestPen) {
			bestPen = pen;
			best = a;
		}
	}
	const sign = local[best] >= 0 ? 1 : -1;
	const axis = box.axes[best];
	return {
		normal: [axis[0] * sign, axis[1] * sign, axis[2] * sign],
		depth: bestPen + radius,
		point
	};
}

/** Sphere centres (relative to the feet) approximating an upright capsule. */
export function capsuleSpheres(height: number, radius: number): number[] {
	const top = Math.max(radius, height - radius);
	return [radius, (radius + top) / 2, top];
}

/** True if a capsule of `height` at `position` overlaps nothing (used before standing up). */
export function capsuleFits(
	world: CollisionWorld,
	position: Vec3,
	height: number,
	radius: number
): boolean {
	const [x, y, z] = position;
	const near = boxesNear(world, [x - radius, y, z - radius], [x + radius, y + height, z + radius]);
	// Shrink slightly so resting contacts (floor, walls) don't count.
	const r = radius - 0.02;
	return capsuleSpheres(height, radius).every((h) =>
		near.every((box) => {
			const c = sphereVsBox([x, y + h, z], r, box);
			return !c || c.depth < 0.01;
		})
	);
}

/** Gameplay volumes (e.g. water) containing a point. */
export function volumesAt(world: CollisionWorld, point: Vec3): WorldVolume[] {
	return world.volumes.filter((v) => {
		const d: Vec3 = [point[0] - v.center[0], point[1] - v.center[1], point[2] - v.center[2]];
		return v.axes.every((a, i) => Math.abs(d[0] * a[0] + d[1] * a[1] + d[2] * a[2]) <= v.half[i]);
	});
}

/** Highest point of a box in world space. */
export function boxTop(box: WorldBox): number {
	return aabb(box)[1][1];
}

/**
 * Nearest spot to `position` (same height) where a capsule fits and has a floor under it,
 * searching outward in rings.
 */
export function findFreeSpot(
	world: CollisionWorld,
	position: Vec3,
	height: number,
	radius: number
): Vec3 {
	const ok = (p: Vec3) => capsuleFits(world, p, height, radius) && hasFloor(world, p, radius);
	if (ok(position)) return position;
	for (let ring = 1; ring <= 10; ring++) {
		const dist = ring * 0.5;
		const count = ring * 8;
		for (let i = 0; i < count; i++) {
			const a = (i / count) * Math.PI * 2;
			const p: Vec3 = [
				position[0] + Math.cos(a) * dist,
				position[1],
				position[2] + Math.sin(a) * dist
			];
			if (ok(p)) return p;
		}
	}
	return position;
}

/** True if a floor (an up-facing surface) is just below the feet. */
export function hasFloor(world: CollisionWorld, position: Vec3, radius: number): boolean {
	const [x, y, z] = position;
	// Sphere bottom 0.15 below the feet: touches a floor without sinking its centre into the slab.
	const probe: Vec3 = [x, y + radius - 0.15, z];
	return boxesNear(world, [x - radius, y - 1, z - radius], [x + radius, y + 1, z + radius]).some(
		(box) => (sphereVsBox(probe, radius, box)?.normal[1] ?? 0) > 0.7
	);
}

/** Height of the water surface if `point` is inside a water volume, else null. */
export function waterSurface(world: CollisionWorld, point: Vec3): number | null {
	let top: number | null = null;
	for (const volume of volumesAt(world, point)) {
		if (volume.kind !== 'water') continue;
		const surface = boxTop(volume);
		top = top === null ? surface : Math.max(top, surface);
	}
	return top;
}

export interface MantleTarget {
	/** Feet position on the ledge. */
	to: Vec3;
	/** Index into the heights tried (0 = tallest). */
	fit: number;
}

/**
 * Find a ledge to climb onto ahead of `position` (feet) along `yaw`.
 * Something must block the way ahead at foot level; the ledge top must lie between `minTop` and
 * `maxTop` (world heights); a capsule of one of `heights` (tried tallest first) must fit on it,
 * over a floor, with room to rise straight up from where the player is.
 */
export function findMantle(
	world: CollisionWorld,
	position: Vec3,
	yaw: number,
	radius: number,
	reach: number,
	minTop: number,
	maxTop: number,
	heights: number[]
): MantleTarget | null {
	const fx = -Math.sin(yaw);
	const fz = -Math.cos(yaw);
	const [x, y, z] = position;
	// Blocked ahead: a short probe capsule just in front of the feet doesn't fit.
	if (capsuleFits(world, [x + fx * 0.35, y + 0.05, z + fz * 0.35], 0.6, radius)) return null;
	const ax = x + fx * (radius + reach);
	const az = z + fz * (radius + reach);
	for (let fit = 0; fit < heights.length; fit++) {
		const h = heights[fit];
		for (let top = Math.max(minTop, y + 0.05); top <= maxTop + 1e-6; top += 0.05) {
			const to: Vec3 = [ax, top + 0.02, az];
			if (!capsuleFits(world, to, h, radius) || !hasFloor(world, to, radius)) continue;
			// Room to rise in place, and halfway onto the ledge, at the ledge height.
			const mid: Vec3 = [(x + ax) / 2, top + 0.02, (z + az) / 2];
			if (!capsuleFits(world, [x, top + 0.02, z], Math.min(h, 0.9), radius)) break;
			if (!capsuleFits(world, mid, Math.min(h, 0.9), radius)) break;
			return { to, fit };
		}
	}
	return null;
}

/**
 * Fraction (0..1) along the segment a->b where it first enters a collision box, or null if it
 * passes through nothing.
 */
export function segmentHit(world: CollisionWorld, a: Vec3, b: Vec3): number | null {
	const lo: Vec3 = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
	const hi: Vec3 = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
	let nearest: number | null = null;
	for (const box of boxesNear(world, lo, hi)) {
		// Slab test in the box's local frame.
		let t0 = 0;
		let t1 = 1;
		let hit = true;
		for (let k = 0; k < 3 && hit; k++) {
			const axis = box.axes[k];
			const start =
				(a[0] - box.center[0]) * axis[0] +
				(a[1] - box.center[1]) * axis[1] +
				(a[2] - box.center[2]) * axis[2];
			const dir = (b[0] - a[0]) * axis[0] + (b[1] - a[1]) * axis[1] + (b[2] - a[2]) * axis[2];
			// Shrink a hair so grazing a surface (e.g. the floor under a point) doesn't count.
			const half = box.half[k] - 0.02;
			if (Math.abs(dir) < 1e-9) {
				if (Math.abs(start) > half) hit = false;
				continue;
			}
			let e0 = (-half - start) / dir;
			let e1 = (half - start) / dir;
			if (e0 > e1) [e0, e1] = [e1, e0];
			t0 = Math.max(t0, e0);
			t1 = Math.min(t1, e1);
			if (t0 > t1) hit = false;
		}
		if (hit && (nearest === null || t0 < nearest)) nearest = t0;
	}
	return nearest;
}

/** True if the segment a->b passes through any collision box (line of sight / light occlusion). */
export function segmentBlocked(world: CollisionWorld, a: Vec3, b: Vec3): boolean {
	return segmentHit(world, a, b) !== null;
}

/**
 * Distance along a ray (unit `direction`) to a vertical capsule standing at `base`, or null if
 * it misses within `maxDistance`. Used for shots against creatures.
 */
export function rayVsCapsule(
	origin: Vec3,
	direction: Vec3,
	maxDistance: number,
	base: Vec3,
	height: number,
	radius: number
): number | null {
	// Closest approach between the ray and the capsule's axis segment, sampled finely enough for
	// gameplay: step along the ray and test the distance to the axis.
	const bottom = base[1] + radius;
	const top = base[1] + Math.max(radius, height - radius);
	const step = radius * 0.5;
	for (let t = 0; t <= maxDistance; t += step) {
		const x = origin[0] + direction[0] * t;
		const y = origin[1] + direction[1] * t;
		const z = origin[2] + direction[2] * t;
		const cy = Math.max(bottom, Math.min(top, y));
		if (Math.hypot(x - base[0], y - cy, z - base[2]) <= radius) return t;
	}
	return null;
}

/**
 * Height of the highest walkable surface (a box top facing up, ramps included) at (x, z) between
 * `below` and `above`, or null if there is none.
 */
export function floorHeightAt(
	world: CollisionWorld,
	x: number,
	z: number,
	above: number,
	below: number
): number | null {
	let best: number | null = null;
	for (const box of boxesNear(world, [x - 0.01, below, z - 0.01], [x + 0.01, above, z + 0.01])) {
		// The face pointing most upward.
		let k = 0;
		for (let i = 1; i < 3; i++) if (Math.abs(box.axes[i][1]) > Math.abs(box.axes[k][1])) k = i;
		const sign = box.axes[k][1] >= 0 ? 1 : -1;
		const n: Vec3 = [box.axes[k][0] * sign, box.axes[k][1] * sign, box.axes[k][2] * sign];
		if (n[1] < 0.7) continue;
		const top: Vec3 = [
			box.center[0] + n[0] * box.half[k],
			box.center[1] + n[1] * box.half[k],
			box.center[2] + n[2] * box.half[k]
		];
		const y = top[1] - (n[0] * (x - top[0]) + n[2] * (z - top[2])) / n[1];
		if (y > above || y < below) continue;
		const d: Vec3 = [x - box.center[0], y - box.center[1], z - box.center[2]];
		const inside = [0, 1, 2].every(
			(j) =>
				j === k ||
				Math.abs(d[0] * box.axes[j][0] + d[1] * box.axes[j][1] + d[2] * box.axes[j][2]) <=
					box.half[j] + 1e-4
		);
		if (inside && (best === null || y > best)) best = y;
	}
	return best;
}
