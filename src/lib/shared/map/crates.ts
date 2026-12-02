import { CORPSES } from '../../content/loot.ts';
import { LOOTABLES, type LootableId } from '../../content/lootables.ts';
import { MAPS } from '../../content/map/under-parish.ts';
import { lootableCentre, lootableOf, openable } from '../items/lootables.ts';
import { boxesNear, hasFloor, sphereVsBox, volumesAt } from './collision.ts';
import type { CollisionWorld } from './collision.ts';
import { toWorld } from './grid.ts';
import type { CratePlacement, MapLayout, PieceDef, Vec3 } from './types.ts';

const round = (v: number): number => Math.round(v * 1000) / 1000;

/**
 * A fixed map's lootables (docs/dev/fixed-map.md): one at every crate and lootable marker its
 * rooms have, as placed by hand. Nothing is rolled away, turned into another kind or kept from the
 * start; a lootable no tool opens yet still has none.
 * A marker's `holds` goes with its crate: what it always holds (the Storeroom's key).
 */
export function roomCrates(layout: MapLayout, pieces: Record<string, PieceDef>): CratePlacement[] {
	const crates: CratePlacement[] = [];
	for (const placement of layout.placements) {
		const piece = pieces[placement.piece];
		const markers = [
			...(piece?.crates ?? []).map((marker) => ({ ...marker, type: undefined, holds: undefined })),
			...(piece?.lootables ?? [])
		];
		for (const marker of markers) {
			if (marker.type && !openable(LOOTABLES[marker.type])) continue;
			crates.push({
				id: `c${crates.length + 1}`,
				position: toWorld(placement, marker.position).map(round) as Vec3,
				yaw: round(marker.yaw + (placement.rotation * Math.PI) / 2),
				tier: placement.tier,
				piece: placement.piece,
				// What kind of room it is in, for loot that belongs in some rooms (none: a passage).
				rooms: (layout.map && MAPS[layout.map]?.kinds[placement.piece]) || [],
				...(marker.type && marker.type !== 'crate' ? { kind: marker.type } : {}),
				...(marker.holds ? { holds: marker.holds } : {})
			});
		}
	}
	return crates;
}

/**
 * Whether a lootable placed in the map fits where it stands: clear of walls, the rest and each
 * other, on floor all over, out of the water unless it lies in it (rooms' markers are checked
 * by this in fixed.test.ts).
 */
export function fitsWhereItIs(
	crate: CratePlacement,
	world: CollisionWorld,
	all: CratePlacement[]
): boolean {
	const def = lootableOf(crate);
	const others = all.filter((other) => other !== crate);
	if (others.some((other) => crowds(other, crate.position, crate.yaw, def.size))) return false;
	return fits(world, crate.position, crate.yaw, def.size, def.wet);
}

/**
 * True when `other` is too close to a lootable of `size` at `centre`, turned to `yaw`: inside its
 * footprint grown by half the other's own width.
 */
function crowds(other: CratePlacement, centre: Vec3, yaw: number, size: Vec3): boolean {
	const dx = other.position[0] - centre[0];
	const dz = other.position[2] - centre[2];
	if (Math.abs(other.position[1] - centre[1]) > 1) return false;
	const [ow, , od] = lootableOf(other).size;
	// Into this one's own frame (the inverse of its turn).
	const x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
	const z = dx * Math.sin(yaw) + dz * Math.cos(yaw);
	const pad = Math.min(ow, od) / 2;
	return Math.abs(x) < size[0] / 2 + pad && Math.abs(z) < size[2] / 2 + pad;
}

/**
 * True when a lootable of `size` at `centre` (floor level), turned to `yaw`, touches no wall,
 * crate or column, stands on floor all over and is out of the water (unless it is `wet`).
 */
function fits(world: CollisionWorld, centre: Vec3, yaw: number, size: Vec3, wet = false): boolean {
	const [w, h, d] = size;
	const cos = Math.cos(yaw);
	const sin = Math.sin(yaw);
	const at = (x: number, y: number, z: number): Vec3 => [
		centre[0] + x * cos + z * sin,
		centre[1] + y,
		centre[2] - x * sin + z * cos
	];
	// Its back lies on the wall line where a crate's would (and a sprawled body doesn't fill the
	// corners of its box): test a little inside the edges.
	const inset = CORPSES.inset;
	const step = 0.25;
	for (let x = -w / 2 + inset; x <= w / 2 - inset + 1e-6; x += step) {
		for (let z = -d / 2 + inset; z <= d / 2 - inset + 1e-6; z += step) {
			for (const y of [Math.min(0.25, h / 2), h * 0.75]) {
				const p = at(x, y, z);
				const r = 0.08;
				const near = boxesNear(
					world,
					[p[0] - r, p[1] - r, p[2] - r],
					[p[0] + r, p[1] + r, p[2] + r]
				);
				if (near.some((box) => sphereVsBox(p, r, box))) return false;
			}
			const foot = at(x, 0, z);
			if (!hasFloor(world, foot, 0.1)) return false;
			if (!wet && volumesAt(world, at(x, 0.1, z)).some((v) => v.kind === 'water')) return false;
		}
	}
	return true;
}

/** The middle of a lootable: what is looked at to open or search it. */
export const crateCentre = lootableCentre;

/** Whether a lootable of this kind fits at a place in a world (a test of the pieces' markers). */
export function lootableFits(
	world: CollisionWorld,
	position: Vec3,
	yaw: number,
	type: LootableId
): boolean {
	return fits(world, position, yaw, LOOTABLES[type].size, LOOTABLES[type].wet);
}
