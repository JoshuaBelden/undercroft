import { describe, expect, it } from 'vitest';
import { ITEMS } from '../../src/lib/content/items.ts';
import { SANITY } from '../../src/lib/content/player/sanity.ts';
import { isBroken } from '../../src/lib/shared/items/durability.ts';
import { THROW_DRAW } from '../../src/lib/shared/items/weapons.ts';
import type { Vec3 } from '../../src/lib/shared/map/types.ts';
import { HAND } from '../../src/lib/shared/player/types.ts';
import type { Session } from '../session.ts';
import { useSessions, kit, Diver } from '../testing/harness.ts';

const SEED = 1;
// On a generated map: the fixed map has no room for what these test yet (docs/dev/fixed-map.md#tests).
const open = useSessions({ generated: true });

/** The middle of the first living creature's body. */
function creatureChest(session: Session): Vec3 {
	const body = session['creatures'].hitBodies()[0];
	return [body.position[0], body.position[1] + body.height * 0.55, body.position[2]];
}

describe('fighting', () => {
	it('a revolver shot hits a creature in front, and enough of them kill it', () => {
		const session = open(SEED);
		const diver = new Diver(session, 'A', kit(['revolver'], ['ammo.revolver', 30]));
		diver.state.flags.godMode = true;
		diver.descend();
		session.admin(diver.id, { kind: 'clearCreatures' });
		session.admin(diver.id, { kind: 'spawnCreature' });
		diver.hold({}, 0.5);
		const events = () => diver.socket.all('tick').flatMap((t) => t.events);
		for (let i = 0; i < 12 && session['creatures'].hitBodies().length; i++) {
			const look = diver.lookAt(creatureChest(session));
			diver.hold({ ...look, aim: true }, 0.1);
			diver.press({ ...look, aim: true, attack: true });
			diver.hold({ ...look, aim: true, reload: i % 6 === 5 }, 0.6);
		}
		expect(events().some((e) => e.kind === 'shot' && e.creature)).toBe(true);
		expect(events().some((e) => e.kind === 'creatureHit')).toBe(true);
		expect(events().some((e) => e.kind === 'creatureDie' && e.by === diver.id)).toBe(true);
		expect(diver.player.stats.kills).toBe(1);
	});

	it('an empty gun clicks, and reloads from the ammo carried', () => {
		const session = open(SEED);
		const inv = kit(['revolver'], ['ammo.revolver', 6]);
		inv.equipment.primary!.loaded = 0;
		const diver = new Diver(session, 'A', inv);
		diver.hold({}, 0.5);
		diver.press({ attack: true });
		diver.hold({}, 3);
		const events = diver.socket.all('tick').flatMap((t) => t.events);
		expect(events.some((e) => e.kind === 'empty')).toBe(true);
		expect(events.some((e) => e.kind === 'reload')).toBe(true);
		expect(diver.state.inventory.equipment.primary!.loaded).toBe(6);
	});

	it('a knife swing hits a creature close in front', () => {
		const session = open(SEED);
		const diver = new Diver(session, 'A', kit(['knife']));
		diver.state.flags.godMode = true;
		diver.descend();
		session.admin(diver.id, { kind: 'clearCreatures' });
		session.admin(diver.id, { kind: 'spawnCreature' });
		const events = () => diver.socket.all('tick').flatMap((t) => t.events);
		for (let i = 0; i < 40 && !events().some((e) => e.kind === 'creatureHit'); i++) {
			// Let it come to us, and stab at it: a tap (held, a knife is drawn back to throw).
			const look = diver.lookAt(creatureChest(session));
			diver.hold({ ...look, attack: true }, 0.1);
			diver.hold(look, 0.15);
		}
		expect(events().some((e) => e.kind === 'swing' && e.hit === 'creature')).toBe(true);
		// Every hit that lands wears the knife.
		expect(diver.state.inventory.equipment.primary?.worn ?? 0).toBeGreaterThan(0);
	});

	it('the shot that wears a gun out breaks it: it stays in the hand, and only clicks after', () => {
		const session = open(SEED);
		session.admin('nobody', { kind: 'clearCreatures' });
		const inv = kit(['revolver'], ['ammo.revolver', 6]);
		const gun = inv.equipment.primary!;
		gun.loaded = 6;
		gun.worn = ITEMS.revolver.durability!.max - 1;
		const diver = new Diver(session, 'A', inv);
		diver.hold({}, 0.5);
		diver.press({ attack: true });
		diver.hold({}, 1);
		diver.press({ attack: true });
		diver.hold({}, 1);
		const events = diver.socket.all('tick').flatMap((t) => t.events);
		expect(events.filter((e) => e.kind === 'shot')).toHaveLength(1);
		expect(events.some((e) => e.kind === 'break' && e.item === 'revolver')).toBe(true);
		expect(events.some((e) => e.kind === 'empty')).toBe(true);
		const held = diver.state.inventory.equipment.primary;
		expect(held?.item).toBe('revolver');
		expect(isBroken(held)).toBe(true);
		expect(held?.loaded).toBe(5);
	});

	it('a brick held back and let go is thrown, and lands', () => {
		const session = open(SEED);
		session.admin('nobody', { kind: 'clearCreatures' });
		const diver = new Diver(session, 'A', kit(['brick']));
		diver.hold({ select: HAND.quick }, 0.5);
		diver.hold({ pitch: -0.3, attack: true }, THROW_DRAW + 0.1);
		diver.hold({ pitch: -0.3 }, 2);
		const events = diver.socket.all('tick').flatMap((t) => t.events);
		expect(events.some((e) => e.kind === 'throw' && e.item === 'brick')).toBe(true);
		expect(events.some((e) => e.kind === 'land' && e.item === 'brick')).toBe(true);
		expect(diver.state.inventory.quick[0]).toBeNull();
	});

	it('creatures attack a player who stands in front of them, and a coat takes the blows', () => {
		const session = open(SEED);
		const diver = new Diver(session, 'A', kit(['coat']));
		diver.descend();
		session.admin(diver.id, { kind: 'clearCreatures' });
		session.admin(diver.id, { kind: 'spawnCreature' });
		diver.hold({}, 12);
		expect(
			diver.state.sanity < SANITY.max || (diver.state.inventory.equipment.defense?.worn ?? 0) > 0
		).toBe(true);
	});
});

describe('attraction', () => {
	it('no witch at the start; a full meter brings one, and the admin bars come in the tick', () => {
		const session = open(SEED);
		const diver = new Diver(session, 'A', kit());
		diver.state.flags.godMode = true;
		diver.descend();
		expect(session['creatures'].alive('witch')).toBe(0);
		session.admin(diver.id, { kind: 'fillAttraction', meter: 'light' });
		diver.hold({}, 0.2);
		expect(session['creatures'].alive('witch')).toBe(1);
		const tick = diver.socket.all('tick').at(-1);
		// The light bar shows full for a moment after it brings one, with why she came.
		expect(tick?.attraction).toEqual({
			noise: expect.any(Number),
			light: 1,
			witches: 1,
			posted: [],
			last: { cause: 'light', seconds: 0 }
		});
		diver.hold({}, 2);
		expect(diver.socket.all('tick').at(-1)?.attraction?.light).toBeLessThan(1);
		session.admin(diver.id, { kind: 'resetAttraction' });
		expect(session['creatures'].attraction.levels.noise).toBe(0);
	});
});
