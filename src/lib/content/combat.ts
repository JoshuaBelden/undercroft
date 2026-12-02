/**
 * How a melee swing finds what it hits (docs/dev/combat.md#reach-and-shape), by the weapon's
 * `shape`, and what a hit from behind does.
 */
export const MELEE = {
	/** A thrust hits what its line passes within this far (m) of, beyond the body's own radius. */
	thrustWidth: 0.2,
	/** A sweep reaches this share of the weapon's range (a flat swing falls a little short). */
	sweepReach: 0.9,
	/**
	 * A hit on a creature from outside `arc` (rad) either side of where it faces does `damage`
	 * times as much: round its flank or from behind. Harder hits stagger it more easily too.
	 */
	flank: { arc: Math.PI / 3, damage: 1.5 }
} as const;
