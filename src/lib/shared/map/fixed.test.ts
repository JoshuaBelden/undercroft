import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { UNDER_PARISH } from '../../content/map/under-parish.ts';
import { addItem, emptyInventory } from '../items/inventory.ts';
import { doorSeconds } from '../items/lootables.ts';
import { buildCollisionWorld } from './collision.ts';
import { doorSize } from './doors.ts';
import { fixedLayout, MAP_PIECES, sealedDoors } from './fixed.ts';
import { buildNav } from './nav.ts';
import { roomPoints, spawnPoint } from './points.ts';
import { MAP_KIT } from '../../content/map/kit.ts';

/** The way in (#150), as built from art/export/rooms into rooms.generated.ts. */
describe('the fixed map', () => {
	// From the way in, the Sewer (the map starts in the room being built while it is built).
	const layout = fixedLayout(1, { ...UNDER_PARISH, start: 'sewer' });

	it('lays out every room the map names, one placement each, its start first', () => {
		expect(layout.placements.map((p) => p.piece).sort()).toEqual(
			UNDER_PARISH.rooms.map((r) => r.room).sort()
		);
		expect(layout.placements[0].piece).toBe('sewer');
		expect(fixedLayout(1).placements[0].piece).toBe(UNDER_PARISH.start);
	});

	it('gives every room built since the way in somewhere to start and a way out (for building)', () => {
		for (const { room } of UNDER_PARISH.rooms) {
			if (room === 'sewer' || room.startsWith('tunnel-')) continue;
			expect(MAP_PIECES[room].spawns.length, room).toBeGreaterThan(0);
			expect(MAP_PIECES[room].extracts.length, room).toBeGreaterThan(0);
		}
	});

	it('puts a lootable at every marker, and the key in the crate that holds it', () => {
		const sewer = MAP_PIECES.sewer;
		const markers = (sewer.crates.length ?? 0) + (sewer.lootables?.length ?? 0);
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

/** The catalogue's grey boxes (scripts/blender/map/catalogue.py), joined by stand-in halls. */
describe('the catalogue of rooms, walked', () => {
	const layout = fixedLayout(1, { ...UNDER_PARISH, start: 'sewer' });
	const world = buildCollisionWorld(layout, MAP_PIECES);

	it('walks from the Sewer to every room of depths 1 and 2, down the Bone Well', () => {
		const nav = buildNav(world, layout, MAP_PIECES, spawnPoint(layout, MAP_PIECES).position);
		for (const room of [
			'smugglers-cellar',
			'explorers-camp',
			'bone-well',
			'pump-room',
			'survey-station',
			'ossuary-hall',
			'burial-gallery',
			'rat-warren',
			'webbed-gallery',
			'sorting-vault',
			'plague-pit',
			'family-mausoleum',
			// The tops of the ways down to depth 3 (each a rope from there).
			'sinkhole',
			'broken-stair',
			'stone-shaft'
		]) {
			expect(pointsIn(nav, room), room).toBeGreaterThan(0);
		}
	});

	it('walks depth 3 from the foot of the Sinkhole: the gallery and every room off it', () => {
		const start = spawnPoint(
			fixedLayout(1, { ...UNDER_PARISH, start: 'quarry-gallery' }),
			MAP_PIECES
		).position;
		const nav = buildNav(world, layout, MAP_PIECES, start);
		for (const room of ['quarry-gallery', 'quarrymens-lodge', 'cistern', 'hoist-shaft']) {
			expect(pointsIn(nav, room), room).toBeGreaterThan(0);
		}
		// And the Sinkhole's floor, under its rope.
		expect(pointsIn(nav, 'sinkhole')).toBeGreaterThan(0);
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
});
