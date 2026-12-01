import { describe, expect, it } from 'vitest';
import { SURVEY } from '../src/lib/content/map/survey.ts';
import { emptyInventory } from '../src/lib/shared/items/inventory.ts';
import { drawnBlocks } from '../src/lib/shared/map/sketch.ts';
import type { Inventory } from '../src/lib/shared/player/types.ts';
import type { Session } from './session.ts';
import { Diver, FakeSocket, kit, useSessions } from './testing/harness.ts';

const SEED = 1;
const open = useSessions();

/** A diver in a quiet session, on the floor where the map starts them. */
function diver(session: Session, name: string, inventory: Inventory = kit(['notebook'])): Diver {
	const d = new Diver(session, name, inventory);
	session.admin(d.id, { kind: 'clearCreatures' });
	d.descend();
	d.hold({}, 0.3);
	return d;
}

/** The blocks drawn in what a diver was last sent. */
function drawn(session: Session, d: Diver): number[] {
	const sketch = d.socket.last('survey')!.drawn;
	const bits = drawnBlocks({ map: '', drawn: sketch }, session.systems.survey.space!);
	return [...bits.keys()].filter((i) => bits[i]);
}

/** The sketchbook in a diver's pack. */
const book = (d: Diver) => d.state.inventory.backpack.find((s) => s?.item === 'notebook')!;

describe('the map', () => {
	it('starts blank, and standing still with a sketchbook sketches what is around you, once a hold', () => {
		const session = open(SEED);
		const a = diver(session, 'A');
		expect(a.socket.last('survey')).toEqual({ type: 'survey', book: true, drawn: '' });
		a.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		const first = drawn(session, a);
		expect(first.length).toBeGreaterThan(0);
		// Where they stand is drawn, and the sketchbook is this map's now.
		expect(first).toContain(session.systems.survey.blockAt(a.state.position));
		expect(book(a).sketch?.map).toBe('under-parish');
		expect(a.state.sketching).toBe(-1);
		// Still holding: no second sketch until it is let go.
		const sent = a.socket.all('survey').length;
		a.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		expect(a.socket.all('survey')).toHaveLength(sent);
		a.hold({}, 0.1);
		expect(a.state.sketching).toBe(0);
	});

	it('needs a sketchbook, of this map or a blank one, and to stand still', () => {
		const session = open(SEED);
		const bare = diver(session, 'Bare', emptyInventory());
		expect(bare.socket.last('survey')).toEqual({ type: 'survey', book: false, drawn: '' });
		bare.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		expect(bare.state.sketching).toBe(0);
		const elsewhere = kit(['notebook']);
		elsewhere.backpack[0]!.sketch = { map: 'somewhere-else', drawn: '' };
		const stranger = diver(session, 'Stranger', elsewhere);
		expect(stranger.socket.last('survey')!.book).toBe(false);
		const walker = diver(session, 'Walker');
		walker.hold({ survey: 'sketch', moveZ: 1 }, 0.5);
		expect(walker.state.sketching).toBe(0);
	});

	it('keeps what is drawn in the sketchbook: carried into another expedition, it is all there', () => {
		const first = open(SEED);
		const a = diver(first, 'A');
		a.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		const kept = drawn(first, a);
		// What they carry out is what they bring down next time.
		const pack = structuredClone(a.state.inventory);
		const next = open(SEED + 1);
		const again = diver(next, 'A', pack);
		expect(drawn(next, again)).toEqual(kept);
	}, 30_000); // two whole expeditions, one after the other

	it('leaves what is drawn out of the tick: each player is sent their own', () => {
		const session = open(SEED);
		const a = diver(session, 'A');
		const b = diver(session, 'B');
		a.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		expect(book(a).sketch).toBeDefined();
		const tick = b.socket.last('tick')!;
		const seen = tick.players.find((p) => p.id === a.id)!.state.inventory;
		expect(seen.backpack.find((s) => s?.item === 'notebook')).toEqual({
			item: 'notebook',
			count: 1
		});
		expect(b.socket.last('survey')!.drawn).toBe('');
	});

	it('shown to a teammate close by, both sketchbooks have everything either had', () => {
		const session = open(SEED);
		const a = diver(session, 'A');
		const b = diver(session, 'B');
		a.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		session.admin(b.id, { kind: 'teleport', room: 'parish-walk' });
		b.hold({}, 0.3);
		b.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		const mine = drawn(session, a);
		const theirs = drawn(session, b);
		expect(theirs.some((block) => !mine.includes(block))).toBe(true);
		// Showing needs them close.
		a.hold({ survey: 'share' }, SURVEY.shareSeconds + 0.2);
		expect(a.state.sharing).toBe(0);
		const [x, y, z] = a.state.position;
		b.put([x + 1, y, z]);
		a.hold({ survey: 'share' }, SURVEY.shareSeconds + 0.2);
		const both = [...new Set([...mine, ...theirs])].sort((p, q) => p - q);
		expect(drawn(session, a)).toEqual(both);
		expect(drawn(session, b)).toEqual(both);
	});

	it('takes the surveyor’s map into a sketchbook, and nothing without one', () => {
		const session = open(SEED);
		const a = diver(session, 'A');
		const bare = diver(session, 'Bare', emptyInventory());
		const survey = session.systems.survey;
		expect(survey.reveal(a.player, [0, 1, 2])).toBe(3);
		expect(survey.reveal(a.player, [1, 2, 3])).toBe(1);
		expect(drawn(session, a)).toEqual([0, 1, 2, 3]);
		expect(survey.reveal(bare.player, [0, 1])).toBe(0);
	});

	it('comes back on a reconnect', () => {
		const session = open(SEED);
		const a = diver(session, 'A');
		a.hold({ survey: 'sketch' }, SURVEY.sketchSeconds + 0.2);
		const sent = a.socket.last('survey')!;
		const socket = new FakeSocket();
		expect(session.reattach(a.id, socket.ws)).toBe(true);
		expect(socket.last('survey')).toEqual(sent);
	});

	it('admin: reveal the whole map, and clear it', () => {
		const session = open(SEED);
		const a = diver(session, 'A');
		session.admin(a.id, { kind: 'revealMap' });
		expect(drawn(session, a)).toHaveLength(session.systems.survey.plan!.blocks.length);
		session.admin(a.id, { kind: 'clearMap' });
		expect(a.socket.last('survey')!.drawn).toBe('');
		expect(book(a).sketch).toBeUndefined();
	});
});
