import {
	buildCollisionWorld,
	capsuleFits,
	floorHeightAt
} from '../src/lib/shared/map/collision.ts';
import { fixedLayout, MAP_PIECES } from '../src/lib/shared/map/fixed.ts';
const layout = fixedLayout(1);
const world = buildCollisionWorld(layout, MAP_PIECES);
for (const x of [60, 70, 80])
	for (const z of [148.5, 148.75, 149.0]) {
		const ys: number[] = [];
		for (
			let y = floorHeightAt(world, x, z, -4.7, -9.6);
			y !== null;
			y = floorHeightAt(world, x, z, y - 0.3, -9.6)
		)
			ys.push(+y.toFixed(2));
		console.log(
			x,
			z,
			ys.join(' '),
			ys.map((y) => capsuleFits(world, [x, y + 0.35, z], 1.0, 0.28)).join(' ')
		);
	}
const p = MAP_PIECES['tunnel-wine-passage'];
console.log('colliders', p.colliders.length, JSON.stringify(p.colliders.slice(0, 3)));
