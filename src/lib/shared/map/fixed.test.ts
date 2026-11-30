import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { UNDER_PARISH } from '../../content/map/under-parish.ts';
import { addItem, emptyInventory } from '../items/inventory.ts';
import { doorSeconds } from '../items/lootables.ts';
import { buildCollisionWorld, floorHeightAt, type CollisionWorld } from './collision.ts';
import { doorSize, isPassage, placementLookup, tierLookup } from './doors.ts';
import {
	fixedLayout,
	MAP_PIECES,
	placementNeighbours,
	placementsAround,
	sealedDoors,
	whereaboutsLookup
} from './fixed.ts';
import { toWorld } from './grid.ts';
import { fitsWhereItIs } from './crates.ts';
import { buildNav } from './nav.ts';
import { byDepth, roomPoints, spawnPoint } from './points.ts';
import { MAP_KIT } from '../../content/map/kit.ts';
import { MOVEMENT } from '../../content/player/movement.ts';
import { SIM_RATE } from '../constants.ts';
import { createPlayerState, idleFrame, stepPlayer } from '../player/simulate.ts';
import type { InputFrame, PlayerState } from '../player/types.ts';
import type { CratePlacement } from './types.ts';

/** The way in (#150), as built from art/export/rooms into rooms.generated.ts. */
describe('the fixed map', () => {
	const layout = fixedLayout(1);

	it('lays out every room the map names, one placement each, its start first', () => {
		expect(layout.placements.map((p) => p.piece).sort()).toEqual(
			UNDER_PARISH.rooms.map((r) => r.room).sort()
		);
		expect(layout.placements[0].piece).toBe('sewer');
		expect(UNDER_PARISH.start).toBe('sewer');
	});

	it('has its ways out where the map keeps them: on depth 1 and 2, none on depth 3', () => {
		const out = UNDER_PARISH.rooms.filter(({ room }) => MAP_PIECES[room].extracts.length);
		// With the Sewer's ladder (a rope with a way out at its top), three on depth 1.
		expect(out.map(({ room, depth }) => `${depth} ${room}`).sort()).toEqual([
			'1 charnel-house',
			'1 smugglers-cellar',
			'2 family-mausoleum'
		]);
		for (const { room } of out) expect(MAP_PIECES[room].extracts, room).toHaveLength(1);
	});

	it('puts every room and passage on one of three depths, the start on the first', () => {
		expect(new Set(UNDER_PARISH.rooms.map((r) => r.depth))).toEqual(new Set([1, 2, 3]));
		expect(layout.placements[0].tier).toBe(0);
		expect(Math.max(...layout.placements.map((p) => p.tier))).toBe(2);
	});

	it('takes the depth a place is on from the room it is in, not its height', () => {
		const tierOf = tierLookup(layout, MAP_PIECES);
		const at = (room: string, [x, y, z]: [number, number, number]) => {
			const p = UNDER_PARISH.rooms.find((r) => r.room === room)!.position;
			return tierOf([p[0] + x, p[1] + y, p[2] + z]);
		};
		// The Bone Well's three rooms, stacked: on the rim, partway down the stair under it (still
		// over the gallery's floor), on the gallery, on down the stair, at the foot.
		expect(at('bone-well-rim', [8.5, 0.05, 0])).toBe(0);
		expect(at('bone-well-gallery', [-6, 13, 6])).toBe(1);
		expect(at('bone-well-gallery', [8.5, 0.05, 0])).toBe(1);
		expect(at('bone-well-floor', [-6, 13, 6])).toBe(2);
		expect(at('bone-well-floor', [8.5, 0.05, 0])).toBe(2);
		// The Parish Walk's lower hall, 3.6 m under its entrance, is the Walk's: depth 1. So is the
		// Sorting Vault's (depth 2) floor, though it is 7 m over the Ossuary Hall's.
		expect(at('parish-walk', [0, -3.5, 50])).toBe(0);
		expect(at('sorting-vault', [0, 0.05, 0])).toBe(1);
		// Out of the map: none.
		expect(tierOf([9999, 0, 9999])).toBeNull();
	});

	it('puts a lootable at every marker, and the key in the crate that holds it', () => {
		const markers = layout.placements.reduce((sum, { piece }) => {
			const def = MAP_PIECES[piece];
			return sum + def.crates.length + (def.lootables?.length ?? 0);
		}, 0);
		expect(layout.crates).toHaveLength(markers);
		expect(layout.crates.filter((c) => c.holds === 'key')).toHaveLength(1);
	});

	it('locks the Storeroom door with the key, a plank door fitted to its doorway; nothing sealed', () => {
		const keyed = layout.doors.filter((d) => d.key === 'key');
		expect(keyed).toHaveLength(1);
		// A plank door of its own, fitted to its doorway.
		expect(keyed[0].type).toBe('simple-wood-door');
		expect(doorSize(keyed[0])[0]).toBeCloseTo(1.2);
		// The stair's door opens onto the first tunnel: no seam is left shut.
		expect(sealedDoors(layout)).toEqual([]);
	});

	it('opens the locked door only for someone carrying its key', () => {
		const door = layout.doors.find((d) => d.key)!;
		const inv = emptyInventory();
		expect(doorSeconds(door, inv)).toBeNull();
		addItem(inv, { item: 'key', count: 1 });
		expect(doorSeconds(door, inv)).toBeGreaterThan(0);
	});

	it('ships each lit room with the UV set its lightmap goes on', () => {
		for (const room of Object.values(MAP_PIECES)) {
			if (!room.lightmap) continue;
			const file = path.join(process.cwd(), 'static', room.url);
			const gltf = JSON.parse(readFileSync(file, 'utf8')) as {
				meshes: { primitives: { attributes: Record<string, number> }[] }[];
			};
			const uv1 = gltf.meshes.some((mesh) =>
				mesh.primitives.some((primitive) => 'TEXCOORD_1' in primitive.attributes)
			);
			expect(uv1, `${room.name} has a lightmap but no TEXCOORD_1`).toBe(true);
		}
	});

	it('has the ladder out as a climbable rope with an exit, drawn by the room', () => {
		const world = buildCollisionWorld(layout, MAP_PIECES);
		const ladder = world.ropes.find((r) => r.exitY !== undefined);
		expect(ladder?.ladder).toBe(true);
		expect(ladder!.exitY! - ladder!.bottom).toBeCloseTo(6);
	});

	it('starts players on the walkway, facing their spawn marker', () => {
		const spawn = spawnPoint(layout, MAP_PIECES);
		expect(spawn.position[1]).toBeCloseTo(0.05);
		expect(spawn.yaw).toBeCloseTo(MAP_PIECES.sewer.spawnYaws![0]);
	});

	it('has a nav grid from the spawn to the Storeroom, down the stair and along the tunnel', () => {
		const world = buildCollisionWorld(layout, MAP_PIECES);
		const nav = buildNav(world, layout, MAP_PIECES, spawnPoint(layout, MAP_PIECES).position);
		const lowest = Math.min(...nav.points.map((p) => p.position[1]));
		// The walkway is at 0, the channel 0.35 below it, the stair's foot 4 m down.
		expect(nav.points.length).toBeGreaterThan(500);
		expect(lowest).toBeLessThan(-3.9);
		// On through the stair's door and down the first tunnel to its far end (5.2 m down, at
		// z 78: Blender's -y).
		const far = nav.points.filter((p) => p.position[2] > 75);
		expect(far.length).toBeGreaterThan(0);
		expect(Math.min(...far.map((p) => p.position[1]))).toBeLessThan(-5);
		// Into the Parish Walk, down both its flights to the lower hall (3.6 m under its entrance),
		// and into the halls off its landing.
		const walk = UNDER_PARISH.rooms.find((r) => r.room === 'parish-walk')!.position;
		expect(lowest).toBeLessThan(walk[1] - 3.5);
		const landing = nav.points.filter((p) => Math.abs(p.position[1] - (walk[1] - 1.44)) < 0.1);
		expect(Math.max(...landing.map((p) => Math.abs(p.position[0] - walk[0])))).toBeGreaterThan(10);
		// Along the hall off its east side into the Charnel House, and up the church stair to the
		// landing 5 m over its floor (in its south-east corner: east, and Blender's south is +z).
		const charnel = UNDER_PARISH.rooms.find((r) => r.room === 'charnel-house')!.position;
		const up = nav.points.filter(
			(p) =>
				Math.abs(p.position[1] - (charnel[1] + 5.04)) < 0.1 &&
				p.position[0] > charnel[0] + 16 &&
				p.position[2] > charnel[2] + 8
		);
		expect(up.length).toBeGreaterThan(0);
		// And off its west side into the Priests' Crypt, up the steps onto the altar's dais (0.6 m,
		// at the crypt's far west end).
		const crypt = UNDER_PARISH.rooms.find((r) => r.room === 'priests-crypt')!.position;
		const dais = nav.points.filter(
			(p) => Math.abs(p.position[1] - (crypt[1] + 0.6)) < 0.05 && p.position[0] < crypt[0] - 26
		);
		expect(dais.length).toBeGreaterThan(0);
		// Through the Walk's far doorway into the Vestry, and up its stair onto the gallery along its
		// east wall (3.6 m up).
		const vestry = UNDER_PARISH.rooms.find((r) => r.room === 'vestry')!.position;
		const gallery = nav.points.filter(
			(p) => Math.abs(p.position[1] - (vestry[1] + 3.6)) < 0.05 && p.position[0] > vestry[0] + 5
		);
		expect(gallery.length).toBeGreaterThan(0);
		// Not out on top of anything: no point higher than the walkway's lip.
		expect(Math.max(...nav.points.map((p) => p.position[1]))).toBeLessThan(0.5);
	});
});

/** Nav points inside a room of the map (its bounds, where it stands: rooms aren't turned). */
function pointsIn(nav: ReturnType<typeof buildNav>, room: string): number {
	const at = UNDER_PARISH.rooms.find((r) => r.room === room)!.position;
	const [lo, hi] = MAP_PIECES[room].bounds!;
	return nav.points.filter(({ position: p }) =>
		[0, 1, 2].every((i) => p[i] >= lo[i] + at[i] && p[i] <= hi[i] + at[i])
	).length;
}

/** The whole map (scripts/blender/map/layout.py): its rooms, the junctions, the passages. */
describe('the Under-Parish, walked', () => {
	const layout = fixedLayout(1);
	const world = buildCollisionWorld(layout, MAP_PIECES);
	const nav = buildNav(world, layout, MAP_PIECES, spawnPoint(layout, MAP_PIECES).position);

	it('walks from the Sewer to every room on all three depths, down the Bone Well', () => {
		// Every way down but the Bone Well's stair is a drop, for your own rope. The Sunken Ossuary
		// is only reached on one, the Drowned Chapel only by swimming the Cistern (the grid walks
		// the floor).
		const apart = ['sunken-ossuary', 'drowned-chapel'];
		for (const { room } of UNDER_PARISH.rooms) {
			if (room.startsWith('tunnel-') || apart.includes(room)) continue;
			expect(pointsIn(nav, room), room).toBeGreaterThan(0);
		}
	});

	it('wades the flooded culvert and the chapel steps', () => {
		const wet = nav.points.filter((p) => p.water);
		expect(wet.length).toBeGreaterThan(0);
	});

	it('crawls the rat runs and squeezes the cracks', () => {
		const low = new Set(nav.points.map((p) => p.clearance));
		expect(low).toContain('crawl');
	});

	it('hangs no rope but the Sewer ladder: explorers bring their own, and pitons', () => {
		expect(world.ropes.map((r) => r.exitY !== undefined)).toEqual([true]);
		expect(world.anchors).toEqual([]);
	});

	// From every room's spawns, rope-only rooms too: every passage meets what it joins, by floor a
	// body fits through, with no step up a player can't take in their stride.
	const roots = layout.placements.flatMap((p) =>
		MAP_PIECES[p.piece].spawns.map((s) => toWorld(p, s))
	);
	const all = buildNav(world, layout, MAP_PIECES, roots);
	const placementAt = placementLookup(layout, MAP_PIECES);
	const where = all.points.map((p) => placementAt(p.position));
	const joins = new Map<number, Set<number>>();
	let step = { dy: 0, between: '' };
	all.points.forEach((point, i) => {
		for (const n of point.neighbours) {
			const [a, b] = [where[i], where[n]];
			if (a === null || b === null || a === b) continue;
			joins.set(a, (joins.get(a) ?? new Set()).add(b));
			// A doorway: a room on one side, a passage on the other (a stair is steps of its own).
			if (isPassage(layout.placements[a].piece) === isPassage(layout.placements[b].piece)) continue;
			const dy = Math.abs(all.points[n].position[1] - point.position[1]);
			if (dy > step.dy) {
				step = { dy, between: `${layout.placements[a].piece} / ${layout.placements[b].piece}` };
			}
		}
	});

	it('joins every passage to both its ends (a dead end, one)', () => {
		// At least: a long passage's box also takes in passages it goes by (`placementLookup`).
		const deadEnds = ['tunnel-outfall'];
		layout.placements.forEach((p, i) => {
			if (!isPassage(p.piece)) return;
			const ends = deadEnds.includes(p.piece) ? 1 : 2;
			expect(joins.get(i)?.size ?? 0, p.piece).toBeGreaterThanOrEqual(ends);
		});
	});

	it('has no lip where a room and a passage meet', () => {
		expect(step.dy, step.between).toBeLessThan(MOVEMENT.stepHeight - 0.05);
	});
});

/**
 * Every room of the map with water in it, standing alone: from the middle of the water, a
 * swimmer can get out (a grey-box basin once had only the thin floor round it, nothing to
 * mantle against).
 */
describe('the Under-Parish, swum', () => {
	const watery = Object.values(MAP_PIECES).filter(
		(p) => !isPassage(p.name) && p.volumes.some((v) => v.kind === 'water')
	);
	it.each(watery.map((p) => p.name))('%s: a swimmer can get out of the water', (name) => {
		const world = buildCollisionWorld(
			{
				seed: 0,
				affliction: null,
				placements: [{ piece: name, position: [0, 0, 0], rotation: 0, tier: 0 }],
				crates: [],
				doors: []
			},
			MAP_PIECES
		);
		for (const water of MAP_PIECES[name].volumes.filter((v) => v.kind === 'water')) {
			const surface = water.center[1] + water.halfExtents[1];
			const out = [0, 1, 2, 3].filter((quarter) => {
				const s = createPlayerState(
					[water.center[0], water.center[1], water.center[2]],
					(quarter * Math.PI) / 2
				);
				swim(s, {}, SIM_RATE, world);
				// Long enough to swim the length of the Cistern.
				for (let i = 0; i < SIM_RATE * 25; i++) {
					swim(s, { moveZ: 1, climb: true }, 1, world);
					if (!s.swimming && !s.wading && s.grounded && s.position[1] > surface) return true;
				}
				return false;
			});
			expect(out.length, `ways out of the water at ${water.center.join(', ')}`).toBeGreaterThan(0);
		}
	});
});

describe('the Priests’ Crypt', () => {
	it('lets you climb out of the robbed grave in front of the altar', () => {
		const world = buildCollisionWorld(
			{
				seed: 0,
				affliction: null,
				placements: [{ piece: 'priests-crypt', position: [0, 0, 0], rotation: 0, tier: 0 }],
				crates: [],
				doors: []
			},
			MAP_PIECES
		);
		// Its floor: in the grave (priests_crypt.py's GRAVE), under the dais's top.
		const floor = floorHeightAt(world, -26.3, 0, 0.5, -2)!;
		expect(floor).toBeLessThan(0);
		const out = [0, 1, 2, 3].filter((quarter) => {
			const s = createPlayerState([-26.3, floor + 0.05, 0], (quarter * Math.PI) / 2);
			swim(s, {}, SIM_RATE / 2, world);
			swim(s, { moveZ: 1, climb: true }, SIM_RATE * 3, world);
			return s.position[1] > floor + 0.9;
		});
		expect(out.length).toBeGreaterThan(0);
	});
});

/** `frames` steps of the shared simulation, the same input each. */
function swim(
	s: PlayerState,
	input: Partial<InputFrame>,
	frames: number,
	world: CollisionWorld
): void {
	for (let i = 0; i < frames; i++) {
		stepPlayer(s, { ...idleFrame(i, s), ...input, seq: i }, world, 1 / SIM_RATE);
	}
}

describe('room names on the fixed map', () => {
	const layout = fixedLayout(1);
	const where = whereaboutsLookup(layout);

	it('names every room (the passages have none)', () => {
		expect(layout.map).toBe(UNDER_PARISH.id);
		for (const { room } of UNDER_PARISH.rooms) {
			if (isPassage(room)) expect(UNDER_PARISH.titles[room], room).toBeUndefined();
			else expect(UNDER_PARISH.titles[room]?.title, room).toBeTruthy();
		}
	});

	it('knows the room, its name and depth where each room starts you', () => {
		for (const placement of layout.placements) {
			const spawn = MAP_PIECES[placement.piece].spawns[0];
			if (!spawn) continue;
			const at = toWorld(placement, spawn);
			const found = where([at[0], at[1] + 0.1, at[2]]);
			expect(found?.room, placement.piece).toBe(placement.piece);
			expect(found?.depth).toBe(placement.tier + 1);
			expect(found?.title).toBe(UNDER_PARISH.titles[placement.piece]);
		}
		expect(where([99999, 0, 99999])).toBeNull();
	});
});

describe('the lootables of the Under-Parish', () => {
	const layout = fixedLayout(1);
	// The rooms alone: a solid lootable is in the collision world, and would be in its own way.
	const world = buildCollisionWorld({ ...layout, crates: [] }, MAP_PIECES);

	it('stand where they fit: clear of walls and each other, on the floor', () => {
		// The Sewer's bone pile, at the walkway's end, hangs a little over its edge (stepped over).
		const known = (c: CratePlacement) => c.piece === 'sewer' && c.kind === 'bonePile';
		const bad = layout.crates
			.filter((crate) => !known(crate) && !fitsWhereItIs(crate, world, layout.crates))
			.map((c) => `${c.piece} ${c.kind ?? 'crate'} at ${c.position.join(', ')}`);
		expect(bad).toEqual([]);
	});

	it('are in every room with a name, but the junctions and passages', () => {
		const rooms = new Set(layout.crates.map((c) => c.piece));
		for (const [room, title] of Object.entries(UNDER_PARISH.titles)) {
			if (title.minor || room === 'parish-walk') continue;
			expect(rooms.has(room), room).toBe(true);
		}
	});
});

describe('drawing only what is near', () => {
	const layout = fixedLayout(1);
	const neighbours = placementNeighbours(layout);
	const index = (room: string) => layout.placements.findIndex((p) => p.piece === room);
	const names = (set: Set<number>) => [...set].map((i) => layout.placements[i].piece);

	it('joins each room to the passages at its doorways, both ways', () => {
		neighbours.forEach((mine, i) => {
			for (const j of mine) expect(neighbours[j], layout.placements[j].piece).toContain(i);
		});
		const rim = neighbours[index('bone-well-rim')].map((i) => layout.placements[i].piece);
		expect(rim).toContain('bone-well-gallery');
		expect(rim.filter(isPassage).length).toBeGreaterThanOrEqual(3);
	});

	it('draws the passage out of a room, what is at its end, and on, but not the whole map', () => {
		const near = placementsAround(neighbours, index('ossuary-hall'), 3);
		expect(names(near)).toEqual(expect.arrayContaining(['ossuary-hall', 'bone-well-gallery']));
		expect(near.size).toBeLessThan(layout.placements.length / 2);
		expect(placementsAround(neighbours, index('sewer'), 0)).toEqual(new Set([index('sewer')]));
	});

	it('draws everything on a generated map (no bounds)', () => {
		const pieces = { ...MAP_PIECES, sewer: { ...MAP_PIECES.sewer, bounds: undefined } };
		expect(placementNeighbours(layout, pieces)).toEqual([]);
	});
});

describe('admin teleports on the fixed map', () => {
	it('go to every room, each name once (the admin screen lists them by name: #152)', () => {
		const names = roomPoints(fixedLayout(1), MAP_PIECES, MAP_KIT).map((p) => p.name);
		expect(new Set(names).size).toBe(names.length);
		for (const { room } of UNDER_PARISH.rooms) {
			if (MAP_PIECES[room].spawns.length) expect(names, room).toContain(room);
		}
		// The Sewer's two doors, each by its marker.
		expect(names).toEqual(expect.arrayContaining(['sewer-door-0', 'sewer-door-1']));
	});

	it('list each room under the depth the map gives it', () => {
		const layout = fixedLayout(1);
		const groups = byDepth(roomPoints(layout, MAP_PIECES, MAP_KIT), tierLookup(layout, MAP_PIECES));
		expect(groups.map((g) => g.heading)).toEqual(['Depth 1', 'Depth 2', 'Depth 3']);
		for (const { room, depth } of UNDER_PARISH.rooms) {
			if (!MAP_PIECES[room].spawns.length) continue;
			expect(groups.find((g) => g.names.includes(room))?.heading, room).toBe(`Depth ${depth}`);
		}
	});
});
