import { describe, expect, it } from 'vitest';
import { realMap, realWorld } from '../testing/maps.ts';
import { buildNav, findPath, gridDistances, lowerStance, nearestPoint, pathLength } from './nav.ts';
import { MAP_PIECES } from './fixed.ts';
import { entryPoint } from './points.ts';

describe('lowerStance', () => {
	it('picks the lower posture either way round', () => {
		expect(lowerStance('stand', 'crouch')).toBe('crouch');
		expect(lowerStance('crawl', 'crouch')).toBe('crawl');
		expect(lowerStance('stand', 'stand')).toBe('stand');
	});
});

describe('pathLength', () => {
	it('sums the segment lengths', () => {
		expect(pathLength([])).toBe(0);
		expect(
			pathLength([
				[0, 0, 0],
				[3, 0, 4],
				[3, 0, 10]
			])
		).toBeCloseTo(11);
	});
});

describe('nav grid on the fixed map', () => {
	// The fixed map's own nav tests (passages, pools, the ladder) are in fixed.test.ts.
	const map = realMap(1);
	const world = realWorld(map);
	const entry = entryPoint(world, map, MAP_PIECES);
	const nav = buildNav(world, map, MAP_PIECES, entry);
	const start = nearestPoint(nav, entry);

	it('where the catacombs begin is on the grid', () => {
		expect(nav.points.length).toBeGreaterThan(100);
		expect(start).toBeGreaterThanOrEqual(0);
	});

	it('every point is reachable from where they begin, through the doors', () => {
		const distance = gridDistances(nav, [start], true);
		const unreachable = nav.points.filter((_, i) => distance[i] === undefined);
		expect(unreachable).toHaveLength(0);
	});

	it('neighbours are symmetric', () => {
		nav.points.forEach((point, i) => {
			for (const n of point.neighbours) expect(nav.points[n].neighbours).toContain(i);
		});
	});

	it('findPath refuses missing endpoints', () => {
		expect(findPath({ points: [], columns: new Map(), closed: new Set() }, -1, 0)).toBeNull();
	});
});
