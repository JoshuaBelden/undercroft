import { describe, expect, it } from 'vitest';
import { standTestWalls } from '../../src/lib/shared/testing/maps.ts';
import { testPoints } from '../../src/lib/shared/map/points.ts';
import type { Vec3 } from '../../src/lib/shared/map/types.ts';
import { Diver, useSessions } from '../testing/harness.ts';

// No room has a wall yet: the test walls stand in the Parish Walk.
const open = useSessions({ edit: standTestWalls });

function flat(a: Vec3, b: Vec3): number {
	return Math.hypot(a[0] - b[0], a[2] - b[2]);
}

describe('admin teleports to things to try out', () => {
	it('lands by each false wall, a locked trunk, every kind of lootable, a stuck crate and the lantern', () => {
		// Awake: his lantern is what he leaves when he is put down.
		const session = open(4, {}, 'gloaming', { awake: true });
		const diver = new Diver(session);
		session.admin(diver.id, { kind: 'clearCreatures' });
		const points = testPoints(session.layout);
		const names = points.map((p) => p.name);
		expect(names).toContain('locked-trunk');
		expect(names).toContain('false-wall-1');
		for (const { name, position } of points) {
			session.admin(diver.id, { kind: 'teleport', room: name });
			// In front of a lootable, freeSpot may step it aside a little (a body lies out from the wall).
			expect(flat(diver.state.position, position), name).toBeLessThan(
				name.startsWith('lootable-') || name === 'locked-trunk' ? 2.01 : 1.51
			);
		}

		// Few crates in a map are plain crates now: make sure one is stuck.
		session['crates'].list().find(({ crate }) => !crate.kind)!.crate.lock = 'jammed';
		const jammed = session['crates'].list().find(({ crate }) => crate.lock === 'jammed')!.crate;
		session.admin(diver.id, { kind: 'teleport', room: 'stuck-crate' });
		expect(flat(diver.state.position, jammed.position)).toBeLessThan(2.5);

		// His lantern, wherever it fell (admin: put him down by you).
		session.admin(diver.id, { kind: 'fell' });
		diver.hold({}, 0.2);
		session.admin(diver.id, { kind: 'teleport', room: 'stuck-crate' });
		session.admin(diver.id, { kind: 'teleport', room: 'lantern' });
		const lantern = session['items'].snapshots().find((i) => i.item === 'lamplighters-lantern')!;
		expect(flat(diver.state.position, lantern.position)).toBeLessThan(1.5);
	});
});
