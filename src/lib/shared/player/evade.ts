import { EVADE } from '../../content/player/evade.ts';
import { aimRay } from '../items/weapons.ts';
import type { InputFrame, PlayerState, SimEvent } from './types.ts';

/**
 * The two defensive moves (docs/dev/combat.md#shove-and-dodge), in the shared simulation so the
 * client predicts them: each a fresh press, paid in stamina, on the floor only, with a cooldown
 * shared between them. A dodge is a quick step and a window a creature's strike misses in; a
 * shove is an event the server resolves (pushing back what is in front).
 */

/** Whether a dodge or shove can be made now: standing or crouched on the floor, free to act. */
function able(s: PlayerState): boolean {
	return (
		s.grounded &&
		!s.swimming &&
		!s.climbing &&
		!s.mantle &&
		!s.downed &&
		s.stance !== 'crawl' &&
		s.evadeCooldown <= 0 &&
		s.bandaging === 0 &&
		s.charging === 0
	);
}

function pay(s: PlayerState, cost: number, events?: SimEvent[]): boolean {
	if (s.flags.infiniteStamina) return true;
	if (s.stamina < cost || s.exhausted) {
		events?.push({ kind: 'winded', item: 'hands' });
		return false;
	}
	s.stamina -= cost;
	return true;
}

/**
 * Each step, before moving: count down, then start a dodge or a shove on a fresh press. `wish` is
 * the way the player is moving on the floor (world x and z), zero if they aren't.
 */
export function stepEvade(
	s: PlayerState,
	input: InputFrame,
	wish: [number, number],
	eye: number,
	dt: number,
	events?: SimEvent[]
): void {
	const dodgePress = input.dodge && !s.dodgeKey;
	const shovePress = input.shove && !s.shoveKey;
	s.dodgeKey = input.dodge;
	s.shoveKey = input.shove;
	s.dodging = Math.max(0, s.dodging - dt);
	s.dodgeLeft = Math.max(0, s.dodgeLeft - dt);
	s.evadeCooldown = Math.max(0, s.evadeCooldown - dt);
	if (!able(s)) return;
	if (dodgePress && pay(s, EVADE.dodge.stamina, events)) {
		// The way you're moving, or straight back from where you look.
		let [x, z] = wish;
		const length = Math.hypot(x, z);
		if (length < 0.01) [x, z] = [Math.sin(s.yaw), Math.cos(s.yaw)];
		else [x, z] = [x / length, z / length];
		s.dodgeX = x;
		s.dodgeZ = z;
		s.dodgeLeft = EVADE.dodge.seconds;
		s.dodging = EVADE.dodge.window;
		s.evadeCooldown = EVADE.cooldown;
		events?.push({ kind: 'dodge' });
	} else if (shovePress && pay(s, EVADE.shove.stamina, events)) {
		const { origin, direction } = aimRay(s, eye);
		s.evadeCooldown = EVADE.cooldown;
		events?.push({ kind: 'shove', origin, direction });
	}
}

/** During a dodge's quick step, the speed it carries you at along its way (else null). */
export function dodgeVelocity(s: PlayerState): [number, number] | null {
	if (s.dodgeLeft <= 0) return null;
	return [s.dodgeX * EVADE.dodge.speed, s.dodgeZ * EVADE.dodge.speed];
}
