import { describe, expect, it, vi } from 'vitest';
import { AFFLICTIONS } from '../../src/lib/content/afflictions.ts';
import { MIDDLE } from '../../src/lib/content/quests.ts';
import { emptyRecord } from '../../src/lib/shared/quests/engine.ts';
import type { QuestRecord } from '../../src/lib/shared/quests/types.ts';
import type { Session } from '../session.ts';
import { useSessions, Diver } from '../testing/harness.ts';

const SEED = 1;
// The Gloaming's rite as quests gate it. Its room, the sealing and his tomb wait on #148's rite sites.
const open = useSessions();

describe("the Gloaming's rite (docs/dev/quests.md#the-rite)", () => {
	const GLOAMING = AFFLICTIONS.gloaming.rite;

	/** Every quest before the last done: the last is open, and they may begin the rite. */
	function ready(): QuestRecord {
		const record = emptyRecord();
		['fontaine', ...MIDDLE].forEach((id, i) => {
			record.quests[id] = { counts: [], committed: {}, done: i + 1 };
		});
		return record;
	}

	function diver(session: Session, name: string, record: QuestRecord | null): Diver {
		const d = new Diver(session, name);
		session.systems.quests.set(d.player, record ? { record, resolved: [] } : null);
		return d;
	}

	/** In the chapel, at the altar, with the creatures gone. */
	function inChapel(session: Session, ...divers: Diver[]): void {
		session.admin(divers[0].id, { kind: 'clearCreatures' });
		for (const d of divers) {
			session.admin(d.id, { kind: 'teleport', room: 'tomb' });
			d.hold({}, 0.3);
		}
	}

	it('only those whose last quest is open can begin it; with none of them there it never starts', () => {
		const session = open(SEED);
		const a = diver(session, 'A', emptyRecord());
		inChapel(session, a);
		a.hold({ interact: true }, GLOAMING.seconds + 0.5);
		expect(session['rite'].performed).toBe(false);
		expect(a.socket.last('tick')!.affliction.rite.gated).toBe(true);
	});

	it('killing him and getting out resolves nothing', () => {
		const resolved = vi.fn();
		const session = open(SEED, { onResolved: resolved });
		const a = diver(session, 'A', ready());
		inChapel(session, a);
		a.hold({ interact: true }, GLOAMING.seconds + 0.5);
		session.admin(a.id, { kind: 'banish' });
		a.hold({}, 0.2);
		a.state.extracted = true;
		a.hold({}, 0.2);
		expect(resolved).not.toHaveBeenCalled();
	});

	it('resolved once, he never rises for them again', () => {
		const session = open(SEED);
		const d = new Diver(session, 'A');
		session.systems.quests.set(d.player, { record: ready(), resolved: ['gloaming'] });
		inChapel(session, d);
		d.hold({ interact: true }, GLOAMING.seconds + 0.5);
		expect(session['rite'].performed).toBe(false);
	});
});
