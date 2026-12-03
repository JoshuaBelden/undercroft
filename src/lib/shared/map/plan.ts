import { segmentBlocked, type CollisionWorld } from './collision.ts';
import { tierLookup } from './doors.ts';
import { toWorld } from './grid.ts';
import type { NavGrid } from './nav.ts';
import type { MapLayout, PieceDef, Vec3 } from './types.ts';

/**
 * A fixed map's floor plan (docs/dev/map.md#the-floor-plan): where there is floor on each depth,
 * on a 1 m grid seen from above, and the 4 m blocks a sketch draws in. Worked out when the rooms
 * are built (`pnpm asset:rooms`, scripts/build-plans.ts) from the nav grid: every floor a body
 * fits on, the same as creatures walk, in water or dry. PLANS in plans.generated.ts.
 */

/** Plan cells are 1 m. */
export const PLAN_CELL = 1;
/** A block, the most a sketch draws at a time: this many metres square. */
export const BLOCK = 4;

/** What a plan cell holds. */
export const ROCK = 0;
export const FLOOR = 1;
export const WATER = 2;

/** As stored (plans.generated.ts): run-length cells, and the blocks flat. */
export interface PlanData {
	depths: {
		depth: number;
		/** World x and z (m) of the first cell's low corner. */
		x0: number;
		z0: number;
		/** Cells across x and z. */
		w: number;
		h: number;
		/** Row by row (z, then x): value, count, value, count..., comma separated. */
		runs: string;
	}[];
	/**
	 * Each block: depth, bx, bz (`blockKey`), then a floor point in it, x, y and z in tenths of a
	 * metre; comma separated.
	 */
	blocks: string;
}

export interface DepthPlan {
	depth: number;
	x0: number;
	z0: number;
	w: number;
	h: number;
	/** ROCK, FLOOR or WATER, row by row. */
	cells: Uint8Array;
}

/** A block of a depth: where it is (world x and z / BLOCK, floored) and a floor point in it. */
export interface PlanBlock {
	depth: number;
	bx: number;
	bz: number;
	/** The floor point nearest its middle: what a sketch has to see. */
	at: Vec3;
}

export interface FloorPlan {
	depths: Map<number, DepthPlan>;
	/** In a fixed order: a sketch is a bit for each. */
	blocks: PlanBlock[];
	/** `blockKey` -> index into `blocks`. */
	index: Map<string, number>;
}

export function blockKey(depth: number, bx: number, bz: number): string {
	return `${depth},${bx},${bz}`;
}

/** The block (world x and z / BLOCK) a position is in. */
export function blockCoords(x: number, z: number): [number, number] {
	return [Math.floor(x / BLOCK), Math.floor(z / BLOCK)];
}

/**
 * The plan of a nav grid built from every room's spawns (`buildNav`), each point on the depth
 * `depthOf` says. A cell is floor if a point in it is dry, water if all of them are wet.
 */
export function planData(nav: NavGrid, depthOf: (position: Vec3) => number | null): PlanData {
	const cells = new Map<number, Map<string, number>>();
	const best = new Map<string, { at: Vec3; score: number }>();
	for (const point of nav.points) {
		const depth = depthOf(point.position);
		if (depth === null) continue;
		const [x, y, z] = point.position;
		const key = `${Math.floor(x / PLAN_CELL)},${Math.floor(z / PLAN_CELL)}`;
		const mine = cells.get(depth) ?? new Map<string, number>();
		cells.set(depth, mine);
		if (mine.get(key) !== FLOOR) mine.set(key, point.water ? WATER : FLOOR);
		// The block's point: dry before wet, then nearest its middle.
		const [bx, bz] = blockCoords(x, z);
		const block = blockKey(depth, bx, bz);
		const score =
			Math.hypot(x - (bx + 0.5) * BLOCK, z - (bz + 0.5) * BLOCK) + (point.water ? BLOCK * 2 : 0);
		if ((best.get(block)?.score ?? Infinity) > score) best.set(block, { at: [x, y, z], score });
	}
	const depths = [...cells.entries()]
		.sort(([a], [b]) => a - b)
		.map(([depth, mine]) => {
			const coords = [...mine.keys()].map((k) => k.split(',').map(Number));
			const xs = coords.map(([x]) => x);
			const zs = coords.map(([, z]) => z);
			const [cx0, cz0] = [Math.min(...xs), Math.min(...zs)];
			const w = Math.max(...xs) - cx0 + 1;
			const h = Math.max(...zs) - cz0 + 1;
			const runs: number[] = [];
			for (let j = 0; j < h; j++) {
				for (let i = 0; i < w; i++) {
					const value = mine.get(`${cx0 + i},${cz0 + j}`) ?? ROCK;
					if (runs.length && runs[runs.length - 2] === value) runs[runs.length - 1]++;
					else runs.push(value, 1);
				}
			}
			return { depth, x0: cx0 * PLAN_CELL, z0: cz0 * PLAN_CELL, w, h, runs: runs.join(',') };
		});
	const blocks = [...best.entries()]
		.map(([key, { at }]) => [...key.split(',').map(Number), ...at.map((v) => Math.round(v * 10))])
		.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[1] - b[1])
		.flat()
		.join(',');
	return { depths, blocks };
}

/** A stored plan, ready to use. */
export function readPlan(data: PlanData): FloorPlan {
	const depths = new Map<number, DepthPlan>();
	for (const { depth, x0, z0, w, h, runs: text } of data.depths) {
		const runs = text.split(',').map(Number);
		const cells = new Uint8Array(w * h);
		let at = 0;
		for (let r = 0; r < runs.length; r += 2) {
			cells.fill(runs[r], at, at + runs[r + 1]);
			at += runs[r + 1];
		}
		depths.set(depth, { depth, x0, z0, w, h, cells });
	}
	const blocks: PlanBlock[] = [];
	const index = new Map<string, number>();
	const flat = data.blocks ? data.blocks.split(',').map(Number) : [];
	for (let i = 0; i < flat.length; i += 6) {
		const [depth, bx, bz, x, y, z] = flat.slice(i, i + 6);
		index.set(blockKey(depth, bx, bz), blocks.length);
		blocks.push({ depth, bx, bz, at: [x / 10, y / 10, z / 10] });
	}
	return { depths, blocks, index };
}

/** What the plan cell at world x, z on a depth holds (ROCK outside the plan). */
export function cellValue(plan: FloorPlan, depth: number, x: number, z: number): number {
	const d = plan.depths.get(depth);
	if (!d) return ROCK;
	const i = Math.floor((x - d.x0) / PLAN_CELL);
	const j = Math.floor((z - d.z0) / PLAN_CELL);
	if (i < 0 || j < 0 || i >= d.w || j >= d.h) return ROCK;
	return d.cells[j * d.w + i];
}

/** The block a position on a depth is in (its index), or -1 if there is no floor there. */
export function blockAt(plan: FloorPlan, depth: number, x: number, z: number): number {
	return plan.index.get(blockKey(depth, ...blockCoords(x, z))) ?? -1;
}

/**
 * What a sketch made from here draws: only what you can see. The block you stand in, and out
 * from it, block by block across the depth you are on, each block whose floor point is in clear
 * sight from your eye and no more than `range` metres from it. Nothing is reached through a block
 * you can't see, so a corner or a pillar stops the pencil.
 */
export function sketchBlocks(
	plan: FloorPlan,
	world: CollisionWorld,
	depth: number,
	feet: Vec3,
	eye: Vec3,
	range: number
): number[] {
	const start = blockAt(plan, depth, feet[0], feet[2]);
	if (start < 0) return [];
	const found = new Set([start]);
	let frontier = [start];
	while (frontier.length) {
		const next: number[] = [];
		for (const index of frontier) {
			const { bx, bz } = plan.blocks[index];
			for (let dx = -1; dx <= 1; dx++) {
				for (let dz = -1; dz <= 1; dz++) {
					const other = plan.index.get(blockKey(depth, bx + dx, bz + dz));
					if (other === undefined || found.has(other)) continue;
					// Its floor point at about chest height, or near the floor in a crawl.
					const [x, y, z] = plan.blocks[other].at;
					const seen = [1.2, 0.4].some((up) => {
						const target: Vec3 = [x, y + up, z];
						const far = Math.hypot(target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]);
						return far <= range && !segmentBlocked(world, eye, target);
					});
					if (!seen) continue;
					found.add(other);
					next.push(other);
				}
			}
		}
		frontier = next;
	}
	return [...found];
}

/** Something named or marked on the map page, shown once its block is drawn. */
export interface PlanLabel {
	/** A room's name (`minor`: a junction's, smaller), a way out, a rope down or up. */
	kind: 'room' | 'minor' | 'out' | 'down' | 'up';
	text: string;
	depth: number;
	/** World x and z (m). */
	at: [number, number];
	/** The block it shows with (-1: never). */
	block: number;
	/** A room's or junction's label: the room (its piece), and its footprint, world x and z (m). */
	room?: { name: string; area: [number, number, number, number] };
}

/** A fixed map as the page draws it: its plan, its depths top first, and its labels. */
export interface SketchMap {
	plan: FloorPlan;
	depths: number[];
	labels: PlanLabel[];
}

/**
 * The map page's map of a fixed layout: the plan (`PLANS`, by `layout.map`), and labels for its
 * rooms (by `titles`), its ways out (extract markers and exit ropes) and its ropes between depths.
 * Null for a map with no plan.
 */
export function sketchMap(
	layout: MapLayout,
	pieces: Record<string, PieceDef>,
	data: PlanData | undefined,
	titles: Record<string, { title: string; minor?: boolean }>
): SketchMap | null {
	if (!data) return null;
	const plan = readPlan(data);
	const tierOf = tierLookup(layout, pieces);
	const depthOf = (p: Vec3): number | null => {
		const tier = tierOf(p);
		return tier === null ? null : tier + 1;
	};
	const labels: PlanLabel[] = [];
	const add = (
		kind: PlanLabel['kind'],
		text: string,
		at: Vec3,
		depth?: number | null,
		room?: PlanLabel['room']
	): void => {
		const d = depth ?? depthOf(at);
		if (d === null) return;
		const label: PlanLabel = {
			kind,
			text,
			depth: d,
			at: [at[0], at[2]],
			block: nearestBlock(plan, d, at)
		};
		if (room) label.room = room;
		labels.push(label);
	};
	// Quest ropes and ways out only where the party's quests have put them (MapLayout.flags).
	const flags = new Set(layout.flags ?? []);
	for (const placement of layout.placements) {
		const piece = pieces[placement.piece];
		if (!piece) continue;
		const depth = placement.tier + 1;
		const title = titles[placement.piece];
		if (title && piece.bounds) {
			const [a, b] = piece.bounds.map((corner) => toWorld(placement, corner));
			const middle: Vec3 = [(a[0] + b[0]) / 2, Math.min(a[1], b[1]) + 0.5, (a[2] + b[2]) / 2];
			const area: [number, number, number, number] = [
				Math.min(a[0], b[0]),
				Math.min(a[2], b[2]),
				Math.max(a[0], b[0]),
				Math.max(a[2], b[2])
			];
			add(title.minor ? 'minor' : 'room', title.title, middle, depth, {
				name: placement.piece,
				area
			});
		}
		for (const extract of piece.extracts) add('out', 'way out', toWorld(placement, extract), depth);
		for (const { position, quest } of piece.questExtracts ?? []) {
			if (flags.has(quest)) add('out', 'way out', toWorld(placement, position), depth);
		}
		for (const rope of piece.ropes) {
			if (rope.quest && !flags.has(rope.quest)) continue;
			const top = toWorld(placement, rope.top);
			if (rope.exit !== undefined) {
				add('out', 'way out', top, depth);
				continue;
			}
			const foot: Vec3 = [top[0], top[1] - rope.length + 0.3, top[2]];
			const upper = depthOf([top[0], top[1] - 0.3, top[2]]) ?? depth;
			const lower = depthOf(foot) ?? depth;
			if (upper === lower) continue;
			add('down', `rope to depth ${lower}`, top, upper);
			add('up', `rope to depth ${upper}`, foot, lower);
		}
	}
	return { plan, depths: [...plan.depths.keys()].sort((a, b) => a - b), labels };
}

/** The block nearest a point on a depth (within 3 blocks), or -1. */
function nearestBlock(plan: FloorPlan, depth: number, at: Vec3): number {
	const [bx, bz] = blockCoords(at[0], at[2]);
	let best = -1;
	let bestDistance = Infinity;
	for (let dx = -3; dx <= 3; dx++) {
		for (let dz = -3; dz <= 3; dz++) {
			const index = plan.index.get(blockKey(depth, bx + dx, bz + dz));
			if (index === undefined) continue;
			const [x, , z] = plan.blocks[index].at;
			const d = Math.hypot(x - at[0], z - at[2]);
			if (d < bestDistance) {
				best = index;
				bestDistance = d;
			}
		}
	}
	return best;
}
