/**
 * Controller rumble effects, played with `rumble(id)` (src/lib/game/input/gamepad.ts).
 * See docs/dev/controller.md.
 */

export interface RumbleEffect {
	/** Milliseconds. */
	duration: number;
	/** The heavy, low motor, 0..1. */
	strong: number;
	/** The light, high motor, 0..1. */
	weak: number;
}

export const RUMBLE = {
	/** Firing a gun. */
	shot: { duration: 90, strong: 0.35, weak: 0.8 },
	/** Firing a gun with several pellets (a shotgun). */
	heavyShot: { duration: 160, strong: 0.9, weak: 1 },
	/** A throw drawn back all the way: a light tick in the hand, let go to throw. */
	throwReady: { duration: 60, strong: 0, weak: 0.35 },
	/** Taking a hit. */
	hit: { duration: 220, strong: 0.7, weak: 0.4 },
	/** Your blow landing on something. */
	landed: { duration: 70, strong: 0.45, weak: 0.3 },
	/** A shove meeting something. */
	shoved: { duration: 110, strong: 0.6, weak: 0.2 },
	/** Going down. */
	downed: { duration: 650, strong: 1, weak: 0.6 }
} as const satisfies Record<string, RumbleEffect>;

export type RumbleId = keyof typeof RUMBLE;
