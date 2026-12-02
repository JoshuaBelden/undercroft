import type { RiteSpec } from '../src/lib/content/afflictions.ts';
import {
	carriesAll,
	riteSites,
	riteSnapshot,
	siteAt,
	takeForRite
} from '../src/lib/shared/affliction/rite.ts';
import type { RiteSnapshot } from '../src/lib/shared/affliction/types.ts';
import type { MapLayout, PieceDef, Vec3 } from '../src/lib/shared/map/types.ts';
import type { PlayerState } from '../src/lib/shared/player/types.ts';

/**
 * The rite of one expedition (docs/dev/rite.md): what the party's quests have taught of it, where
 * it can be performed (any rite site in the map), whether a player can perform it, whether it has
 * been (summoning the manifestation), and whether what it summoned has been put down (resolving it).
 */
export class RiteDirector {
	/** The quests done by anyone down here: what they know of the rite (RiteSpec.clues). */
	taught: ReadonlySet<string> = new Set();
	/** The rite has been performed in this expedition: it summoned the manifestation. */
	performed = false;
	/** Where it was performed: where what it summoned appears. */
	performedAt: Vec3 | null = null;
	/** What it summoned has been put down: the Affliction is resolved. */
	resolved = false;
	/** Every rite site in the map: each room's `rite-*` markers, in world space. */
	readonly sites: Vec3[];

	constructor(
		private spec: RiteSpec,
		layout: MapLayout,
		pieces: Record<string, PieceDef>
	) {
		this.sites = riteSites(layout, pieces);
	}

	snapshot(): RiteSnapshot {
		return riteSnapshot(this.spec, this.taught, this.performed, this.resolved);
	}

	/** The rite site a position is at (within `reach` across, on its floor), or null. */
	siteAt(position: Vec3): Vec3 | null {
		return siteAt(this.sites, position, this.spec.reach);
	}

	/** The holder: at a rite site, carrying everything the rite needs. */
	canPerform(state: PlayerState): boolean {
		return (
			!this.performed &&
			this.siteAt(state.position) !== null &&
			carriesAll(state.inventory, this.spec.requirements)
		);
	}

	/** The rite uses up what it needed. */
	take(state: PlayerState): void {
		for (const { item, count } of this.spec.requirements) takeForRite(state.inventory, item, count);
	}
}
