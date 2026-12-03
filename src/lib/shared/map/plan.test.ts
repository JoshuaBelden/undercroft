import { describe, expect, it } from 'vitest';
import { UNDER_PARISH } from '../../content/map/under-parish.ts';
import { emptyInventory, newStack, sanitizeStack } from '../items/inventory.ts';
import { fixedLayout, MAP_PIECES } from './fixed.ts';
import { blockAt, cellValue, FLOOR, readPlan, ROCK, sketchMap, WATER } from './plan.ts';
import { PLANS } from './plans.generated.ts';
import {
	drawInto,
	drawnBlocks,
	encodeDrawn,
	shareSketches,
	SKETCH_MAX,
	sketchbookFor,
	sketchSpace,
	withoutSketches
} from './sketch.ts';
import type { Vec3 } from './types.ts';
import { toWorld } from './grid.ts';

const layout = fixedLayout(1);
const data = PLANS[UNDER_PARISH.id];
const plan = readPlan(data);

describe('the floor plan', () => {
	it('has the three depths, and floor under every room’s spawns', () => {
		expect([...plan.depths.keys()]).toEqual([1, 2, 3]);
		for (const placement of layout.placements) {
			for (const spawn of MAP_PIECES[placement.piece].spawns) {
				const [x, , z] = toWorld(placement, spawn);
				const depth = placement.tier + 1;
				expect(cellValue(plan, depth, x, z), placement.piece).not.toBe(ROCK);
				expect(blockAt(plan, depth, x, z), placement.piece).toBeGreaterThanOrEqual(0);
			}
		}
		expect(cellValue(plan, 1, 99999, 99999)).toBe(ROCK);
	});

	it('knows water from dry floor (the Cistern is swum)', () => {
		const counts = [...plan.depths.values()].map((d) => ({
			floor: d.cells.filter((c) => c === FLOOR).length,
			water: d.cells.filter((c) => c === WATER).length
		}));
		expect(counts.every((c) => c.floor > 1000)).toBe(true);
		expect(counts[2].water).toBeGreaterThan(100);
	});

	it('names every room on the page, where a sketch can draw it', () => {
		const map = sketchMap(layout, MAP_PIECES, data, UNDER_PARISH.titles)!;
		const rooms = map.labels.filter((l) => l.kind === 'room' || l.kind === 'minor');
		expect(rooms).toHaveLength(Object.keys(UNDER_PARISH.titles).length);
		for (const label of rooms) expect(label.block, label.text).toBeGreaterThanOrEqual(0);
		// Each names its room (the room viewer's map links to it) and the footprint round its name.
		expect(new Set(rooms.map((l) => l.room?.name))).toEqual(
			new Set(Object.keys(UNDER_PARISH.titles))
		);
		for (const label of rooms) {
			const [x0, z0, x1, z1] = label.room!.area;
			expect(x0 < x1 && z0 < z1, label.text).toBe(true);
			expect(label.at[0] >= x0 && label.at[0] <= x1, label.text).toBe(true);
			expect(label.at[1] >= z0 && label.at[1] <= z1, label.text).toBe(true);
		}
		expect(map.labels.filter((l) => l.kind === 'out').every((l) => !l.room)).toBe(true);
		// The ways out. No ropes hang between depths (explorers bring their own): none marked.
		expect(map.labels.filter((l) => l.kind === 'out').length).toBeGreaterThanOrEqual(3);
		expect(map.labels.filter((l) => l.kind === 'down' || l.kind === 'up')).toEqual([]);
	});
});

describe('the sketchbook', () => {
	const count = plan.blocks.length;
	const space = sketchSpace(plan, UNDER_PARISH.frame);

	it('keeps every block of the map in its frame', () => {
		expect([...space.bit].filter((b) => b < 0)).toEqual([]);
		expect(new Set(space.bit).size).toBe(count);
	});

	it('keeps its drawn blocks as text, and back; the whole map in about a kilobyte', () => {
		const drawn = new Uint8Array(count);
		for (const i of [0, 7, 8, 100, count - 1]) drawn[i] = 1;
		const text = encodeDrawn(drawn, space);
		expect(text.length).toBeLessThan(100);
		expect(drawnBlocks({ map: 'under-parish', drawn: text }, space)).toEqual(drawn);
		expect(drawnBlocks({ map: 'under-parish', drawn: 'not base64!' }, space)).toEqual(
			new Uint8Array(count)
		);
		expect(encodeDrawn(new Uint8Array(count), space)).toBe('');
		const whole = encodeDrawn(new Uint8Array(count).fill(1), space);
		expect(whole.length).toBeLessThan(SKETCH_MAX / 2);
		expect(drawnBlocks({ map: 'under-parish', drawn: whole }, space)).toEqual(
			new Uint8Array(count).fill(1)
		);
	});

	it('keeps what is drawn where it was drawn when the map is rebuilt', () => {
		const book = newStack('notebook');
		drawInto(book, 'under-parish', [10, 500, count - 1], space);
		const where = (s: typeof space) => {
			const bits = drawnBlocks(book.sketch, s);
			return s.plan.blocks.filter((_, i) => bits[i]).map((b) => `${b.depth},${b.bx},${b.bz}`);
		};
		const before = where(space);
		// The same map with a block more at the front of its list: every index moves on one.
		const grown = {
			...plan,
			blocks: [{ depth: 1, bx: -40, bz: -10, at: [0, 0, 0] as Vec3 }, ...plan.blocks]
		};
		expect(where(sketchSpace(grown, UNDER_PARISH.frame))).toEqual(before);
	});

	it('is of one map from its first sketch, and two shown each other have both', () => {
		const a = newStack('notebook');
		const b = newStack('notebook');
		expect(drawInto(a, 'under-parish', [1, 2], space)).toBe(2);
		expect(a.sketch?.map).toBe('under-parish');
		expect(drawInto(a, 'elsewhere', [3], space)).toBe(0);
		drawInto(b, 'under-parish', [5], space);
		expect(shareSketches(a, b, 'under-parish', space)).toBe(true);
		const both = [1, 2, 5];
		for (const book of [a, b]) {
			const bits = drawnBlocks(book.sketch, space);
			expect([...bits.keys()].filter((i) => bits[i])).toEqual(both);
		}
		expect(shareSketches(a, b, 'under-parish', space)).toBe(false);
	});

	it('is the one of this map you carry, else a blank one', () => {
		const inv = emptyInventory();
		const other = newStack('notebook');
		other.sketch = { map: 'elsewhere', drawn: '' };
		inv.backpack[0] = other;
		expect(sketchbookFor(inv, 'under-parish')).toBeNull();
		const blank = newStack('notebook');
		inv.backpack[1] = blank;
		expect(sketchbookFor(inv, 'under-parish')).toBe(blank);
		const mine = newStack('notebook');
		mine.sketch = { map: 'under-parish', drawn: '' };
		inv.backpack[2] = mine;
		expect(sketchbookFor(inv, 'under-parish')).toBe(mine);
	});

	it('is kept through a save, and left out of the tick', () => {
		const book = newStack('notebook');
		drawInto(book, 'under-parish', [4], space);
		expect(sanitizeStack(JSON.parse(JSON.stringify(book)))).toEqual(book);
		expect(
			sanitizeStack({ ...book, sketch: { map: 'BAD MAP', drawn: '' } })?.sketch
		).toBeUndefined();
		expect(sanitizeStack({ item: 'key', count: 1, sketch: book.sketch })?.sketch).toBeUndefined();
		const inv = emptyInventory();
		inv.backpack[0] = book;
		const sent = withoutSketches(inv);
		expect(sent.backpack[0]).toEqual({ item: 'notebook', count: 1 });
		expect(inv.backpack[0]?.sketch).toBeDefined();
		const plain = emptyInventory();
		expect(withoutSketches(plain)).toBe(plain);
	});
});
