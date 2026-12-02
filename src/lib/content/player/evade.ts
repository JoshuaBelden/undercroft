/**
 * The two defensive moves (docs/dev/combat.md#shove-and-dodge), each a fresh press, paid for in
 * stamina, on the floor only (not swimming, climbing, crawling or down).
 */
export const EVADE = {
	/**
	 * A quick step in the way you're moving (back, if you aren't): `speed` m/s for `seconds`, and
	 * a creature's strike misses you for `window` seconds from the start.
	 */
	dodge: { stamina: 18, speed: 7, seconds: 0.25, window: 0.35 },
	/**
	 * Both hands out in front: every creature within `reach` m and `arc` rad either side of where
	 * you look is pushed back (`push` m) and reels `stagger` seconds; one winding up its strike
	 * loses it.
	 */
	shove: { stamina: 12, reach: 1.7, arc: 0.8, push: 1.4, stagger: 0.6 },
	/** Seconds after either before you can do either again. */
	cooldown: 0.6,
	/** On the keyboard, a movement key pressed twice within this (s) dodges that way. */
	doubleTap: 0.25
} as const;
