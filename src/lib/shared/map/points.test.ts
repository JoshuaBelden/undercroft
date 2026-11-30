import { describe, expect, it } from 'vitest';
import { byDepth } from './points.ts';

describe('byDepth', () => {
	it('groups by depth, shallowest first and by name, the placeless last as given', () => {
		const points = [
			{ name: 'well', position: [0, -20, 0] as [number, number, number] },
			{ name: 'tomb' },
			{ name: 'sewer', position: [0, 0, 0] as [number, number, number] },
			{ name: 'crypt', position: [0, -1, 0] as [number, number, number] },
			{ name: 'nowhere', position: [0, 99, 0] as [number, number, number] },
			{ name: 'lantern' }
		];
		const tierOf = ([, y]: [number, number, number]) => (y > 50 ? null : y < -10 ? 1 : 0);
		expect(byDepth(points, tierOf)).toEqual([
			{ heading: 'Depth 1', names: ['crypt', 'sewer'] },
			{ heading: 'Depth 2', names: ['well'] },
			{ heading: 'Other', names: ['tomb', 'nowhere', 'lantern'] }
		]);
	});
});
