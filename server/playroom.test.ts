import { describe, expect, it } from 'vitest';
import { placementLookup } from '../src/lib/shared/map/doors.ts';
import { Diver, useSessions } from './testing/harness.ts';

const open = useSessions();

// The room viewer's play mode (docs/dev/room-viewer.md#play-mode) puts you in a room by its id.
describe('play mode: teleporting into a room by its id', () => {
	it('lands in the room the viewer names, on the full map', () => {
		const session = open(1);
		const diver = new Diver(session, 'A');
		const at = placementLookup(session.layout, session.pieces);
		for (const room of ['parish-walk', 'rat-warren', 'quarry-gallery']) {
			session.admin(diver.id, { kind: 'teleport', room });
			diver.hold({}, 0.2);
			const index = at(diver.state.position);
			expect(index === null ? null : session.layout.placements[index].piece).toBe(room);
		}
	});
});
