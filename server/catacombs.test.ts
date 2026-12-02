import { describe, expect, it, vi } from 'vitest';
import { ROPE } from '../src/lib/content/rope.ts';
import type { Kept } from '../src/lib/shared/items/types.ts';
import type { Anchor } from '../src/lib/shared/map/collision.ts';
import { HAND } from '../src/lib/shared/player/types.ts';
import { Catacombs } from './catacombs.ts';
import type { Session } from './session.ts';
import { Diver, kit, useSessions } from './testing/harness.ts';

const open = useSessions();

/** A piton where the diver stands, over a drop 8 m deep (`pitonAnchor` finds the real ones). */
function pitonHere(diver: Diver, id = 'piton-0'): Anchor {
	const [x, y, z] = diver.state.position;
	return {
		id,
		position: [x, y, z],
		top: [x + 0.45, y + 0.9, z],
		landing: [x - 0.15, y, z],
		knot: [x, y + 0.7, z - 0.4],
		lip: [x + 0.08, y, z],
		bottom: y - 8
	};
}

/** A diver in a quiet session, holding the rope pack ready. */
function roper(session: Session): Diver {
	const diver = new Diver(session, 'A', kit(['rope-pack']));
	session.admin(diver.id, { kind: 'clearCreatures' });
	diver.hold({}, 0.3);
	const pack = diver.state.inventory.quick.findIndex((s) => s?.item === 'rope-pack');
	diver.hold({ select: HAND.quick + pack }, 0.3);
	return diver;
}

describe('the catacombs remember pitons and tied ropes', () => {
	it('keeps what is there each time a rope is tied or untied, and finds it next expedition', () => {
		const kept = vi.fn<(part: Partial<Kept>) => void>();
		const first = open(1, { onKeep: kept });
		const diver = roper(first);
		const piton = pitonHere(diver);
		first.systems.ropes.remember({ pitons: [piton], tied: [] });
		// Remembered on the way in: not something new to keep.
		expect(kept).not.toHaveBeenCalled();
		const pack = diver.state.inventory.quick.findIndex((s) => s?.item === 'rope-pack');
		diver.hold({ select: HAND.quick + pack, interact: true }, ROPE.tieSeconds + 0.3);
		const after = kept.mock.calls.at(-1)![0].ropes!;
		expect(after.pitons.map((p) => p.id)).toEqual(['piton-0']);
		expect(after.tied).toEqual([{ anchor: 'piton-0', by: diver.id, name: 'A', item: 'rope-pack' }]);

		// The host goes down again: the piton and the rope are where they were left.
		const again = open(2);
		again.remember({ ropes: after, doors: [], marks: [], walls: [] });
		const next = new Diver(again, 'B');
		expect(next.socket.last('ropes')!.pitons.map((p) => p.id)).toEqual(['piton-0']);
		expect(next.socket.last('ropes')!.tied).toHaveLength(1);
		expect(again.world.ropes.some((r) => r.id === 'tied-piton-0')).toBe(true);
		expect(again.world.anchors.some((a) => a.id === 'piton-0')).toBe(true);
	}, 60_000); // two whole expeditions, one after the other

	it('forgets a rope untied, and one on a piton that is gone', () => {
		const kept = vi.fn<(part: Partial<Kept>) => void>();
		const session = open(1, { onKeep: kept });
		const diver = roper(session);
		const piton = pitonHere(diver);
		session.systems.ropes.remember({
			pitons: [piton],
			tied: [{ anchor: 'piton-9', by: 'x', name: 'X', item: 'rope-pack' }]
		});
		expect(diver.socket.last('ropes')!.tied).toEqual([]);
		const pack = diver.state.inventory.quick.findIndex((s) => s?.item === 'rope-pack');
		diver.hold({ select: HAND.quick + pack, interact: true }, ROPE.tieSeconds + 0.3);
		expect(kept.mock.calls.at(-1)![0].ropes!.tied).toHaveLength(1);
		// Back on the ledge, off the rope, and untie it.
		diver.state.climbing = null;
		diver.put(piton.position);
		diver.hold({ interact: true }, ROPE.tieSeconds + 0.3);
		expect(kept.mock.calls.at(-1)![0].ropes!.tied).toEqual([]);
		expect(kept.mock.calls.at(-1)![0].ropes!.pitons).toHaveLength(1);
	});

	it('only once, before anyone is down there', () => {
		const session = open(1);
		const diver = roper(session);
		session.remember({
			ropes: { pitons: [pitonHere(diver)], tied: [] },
			doors: [],
			marks: [],
			walls: []
		});
		expect(diver.socket.last('ropes')!.pitons).toEqual([]);
	});
});

describe('Catacombs (no database: kept in memory)', () => {
	it('keeps each host’s map apart, each part on its own', async () => {
		const catacombs = new Catacombs();
		const none: Kept = { ropes: { pitons: [], tied: [] }, doors: [], marks: [], walls: [] };
		const ropes = {
			pitons: [],
			tied: [{ anchor: 'piton-0', by: 'a', name: 'A', item: 'rope-pack' }]
		};
		expect(await catacombs.kept('host-1', 'under-parish')).toEqual(none);
		catacombs.keep('host-1', 'under-parish', { ropes });
		catacombs.keep('host-1', 'under-parish', { doors: ['sewer:door-0'] });
		expect(await catacombs.kept('host-1', 'under-parish')).toEqual({
			...none,
			ropes,
			doors: ['sewer:door-0']
		});
		expect(await catacombs.kept('host-2', 'under-parish')).toEqual(none);
		// A copy: what was kept doesn't change under it.
		(await catacombs.kept('host-1', 'under-parish')).ropes.tied.length = 0;
		expect((await catacombs.kept('host-1', 'under-parish')).ropes.tied).toHaveLength(1);
	});
});
