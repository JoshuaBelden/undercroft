import { MAPS, UNDER_PARISH, type MapDef, type RoomTitle } from '../../content/map/under-parish.ts';
import { roomCrates } from './crates.ts';
import { isPassage, placeDoors, placementLookup } from './doors.ts';
import { toWorld } from './grid.ts';
import { ROOMS } from './rooms.generated.ts';
import type { MapLayout, PieceDef, RoomDef, Vec3, WallPlacement } from './types.ts';

/**
 * The fixed map (docs/dev/fixed-map.md): every expedition is laid out from the map's data, its
 * rooms where they stand, nothing generated: one placement per room, which collision, doors, ropes
 * and crates read.
 */

/** Every room the map is built of, as the pieces a layout names. */
export const MAP_PIECES: Record<string, RoomDef> = ROOMS;

/** The map laid out: its rooms, a crate at every lootable marker, a door at every door marker. */
export function fixedLayout(
	seed: number,
	map: MapDef = UNDER_PARISH,
	pieces: Record<string, PieceDef> = MAP_PIECES
): MapLayout {
	for (const { room } of map.rooms) {
		if (!pieces[room]) throw new Error(`The map names a room that isn't built: "${room}"`);
	}
	const layout: MapLayout = {
		seed,
		map: map.id,
		affliction: null,
		// The room players start in first: a layout's first placement is its start (spawnPoint).
		// Each room's level of the map (its tier, 0 first) is its depth's (1-3).
		placements: startFirst(map, pieces).map(({ room, position, rotation, depth }) => ({
			piece: room,
			position,
			rotation,
			tier: depth - 1
		})),
		crates: [],
		doors: []
	};
	layout.crates = roomCrates(layout, pieces);
	layout.doors = placeDoors(layout, pieces);
	layout.walls = roomWalls(layout, pieces);
	return layout;
}

/**
 * The walls standing in the rooms' openings (wall-<kind>-<n> markers: docs/dev/world.md#walls),
 * each `<room>:<marker>`, so it is the same wall from one expedition to the next.
 */
function roomWalls(layout: MapLayout, pieces: Record<string, PieceDef>): WallPlacement[] {
	return layout.placements.flatMap((placement) =>
		(pieces[placement.piece]?.walls ?? []).map((wall) => ({
			id: `${placement.piece}:${wall.marker}`,
			piece: placement.piece,
			position: toWorld(placement, wall.position),
			rotation: placement.rotation,
			tier: placement.tier,
			yaw: wall.yaw + (placement.rotation * Math.PI) / 2,
			size: [...wall.size] as Vec3,
			...(wall.kind && { kind: wall.kind })
		}))
	);
}

/** The map's rooms, its start (`MapDef.start`) first; the rest as they were. */
function startFirst({ rooms, start }: MapDef, pieces: Record<string, PieceDef>): MapDef['rooms'] {
	const at = rooms.findIndex(({ room }) => room === start);
	if (at < 0) throw new Error(`The map starts in a room it doesn't have: "${start}"`);
	if (!pieces[start]?.spawns.length)
		throw new Error(`The start room "${start}" has no spawn marker`);
	return [rooms[at], ...rooms.filter((_, i) => i !== at)];
}

/** Where someone stands on a fixed map: the room or passage, its name (none for a passage), its depth. */
export interface Whereabouts {
	/** The placement (index into `layout.placements`). */
	index: number;
	room: string;
	title: RoomTitle | null;
	passage: boolean;
	/** 1-3. */
	depth: number;
}

/**
 * The room (or passage) a world position is in on a fixed map, named from its map's titles; null
 * outside them all.
 */
export function whereaboutsLookup(
	layout: MapLayout,
	pieces: Record<string, PieceDef> = MAP_PIECES
): (position: Vec3) => Whereabouts | null {
	const titles = (layout.map && MAPS[layout.map]?.titles) || {};
	const placementAt = placementLookup(layout, pieces);
	return (position) => {
		const index = placementAt(position);
		if (index === null) return null;
		const { piece, tier } = layout.placements[index];
		return {
			index,
			room: piece,
			title: titles[piece] ?? null,
			passage: isPassage(piece),
			depth: tier + 1
		};
	};
}

/** The ids of the doors the map keeps shut (`MapDef.sealed`: seams to rooms not built yet). */
export function sealedDoors(layout: MapLayout, map: MapDef = UNDER_PARISH): string[] {
	return layout.doors
		.filter((door) => door.marker && map.sealed.includes(`${door.piece}/${door.marker}`))
		.map((door) => door.id);
}

/**
 * Which placements of a fixed map touch each other (by their bounds, `margin` m apart at most):
 * a room and the passages at its doorways, a passage and the rooms at its ends, the rooms of the
 * Bone Well stacked on each other. For drawing only what is near (`placementsAround`). Empty
 * when a placement has no bounds (none does): draw everything.
 */
export function placementNeighbours(
	layout: MapLayout,
	pieces: Record<string, PieceDef> = MAP_PIECES,
	margin = 1
): number[][] {
	const boxes = layout.placements.map((placement) => {
		const bounds = pieces[placement.piece]?.bounds;
		if (!bounds) return null;
		const [a, b] = bounds.map((corner) => toWorld(placement, corner));
		return {
			lo: a.map((v, i) => Math.min(v, b[i]) - margin),
			hi: a.map((v, i) => Math.max(v, b[i]) + margin)
		};
	});
	if (boxes.some((box) => box === null)) return [];
	return boxes.map((a, i) =>
		boxes.flatMap((b, j) =>
			j !== i && [0, 1, 2].every((k) => a!.lo[k] <= b!.hi[k] && b!.lo[k] <= a!.hi[k]) ? [j] : []
		)
	);
}

/** A placement and every one within `hops` joins of it (`placementNeighbours`). */
export function placementsAround(neighbours: number[][], index: number, hops: number): Set<number> {
	const found = new Set([index]);
	let frontier = [index];
	for (let hop = 0; hop < hops; hop++) {
		const next: number[] = [];
		for (const i of frontier) {
			for (const j of neighbours[i] ?? []) {
				if (found.has(j)) continue;
				found.add(j);
				next.push(j);
			}
		}
		frontier = next;
	}
	return found;
}
