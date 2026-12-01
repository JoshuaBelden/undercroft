import type { RiteSpec } from '../src/lib/content/afflictions.ts';
import {
	carriesAll,
	revealed,
	riteCount,
	riteSnapshot,
	takeForRite
} from '../src/lib/shared/affliction/rite.ts';
import type { RiteSnapshot } from '../src/lib/shared/affliction/types.ts';
import {
	LEVEL_HEIGHT,
	cellKey,
	occupiedCells,
	toWorld,
	worldCell
} from '../src/lib/shared/map/grid.ts';
import type { MapLayout, PieceDef, Vec3 } from '../src/lib/shared/map/types.ts';
import type { PlayerState } from '../src/lib/shared/player/types.ts';

/**
 * The rite of one expedition: how many hints have been found (what players know), where it is
 * held, whether a player can perform it, whether it has been (summoning the manifestation), and
 * whether what it summoned has been banished (resolving it). See docs/dev/rite.md.
 */
export class RiteDirector {
	/** Hints found, counting those the party already knew from earlier runs. */
	clues = 0;
	/** The rite has been performed in this expedition: it summoned the manifestation. */
	performed = false;
	/** What it summoned has been banished: the Affliction is resolved. */
	resolved = false;
	/** Put down, it left what is to be laid (RiteSpec.laid): it lies there to be carried home. */
	fallen = false;
	/** Cells of the room the rite is held in. */
	private cells: Set<string>;
	/** Where the rite is performed (its room's first rite marker): where `laid` is laid. */
	readonly tomb: Vec3 | null;

	constructor(
		private spec: RiteSpec,
		layout: MapLayout,
		pieces: Record<string, PieceDef>
	) {
		this.cells = cellsOf(layout, pieces, spec.room);
		const placement = layout.placements.find((p) => p.piece === spec.room);
		const marker = placement ? pieces[placement.piece]?.rites[0] : undefined;
		this.tomb = placement && marker ? toWorld(placement, marker) : null;
	}

	/** Every hint has been found: nothing is hidden any more. */
	get complete(): boolean {
		return this.clues >= this.spec.clues.length;
	}

	/** The room has been revealed (by its hint, or by finding them all). */
	get roomKnown(): boolean {
		return revealed(this.spec, this.clues).room;
	}

	/**
	 * A hint item was read: the next hint is learned, whichever copy it was. Returns what it says
	 * and what it revealed, or null if there was nothing left to learn.
	 */
	find(): { text: string; requirements: string[]; room: string | null } | null {
		if (this.complete) return null;
		const before = revealed(this.spec, this.clues);
		this.clues++;
		const after = revealed(this.spec, this.clues);
		return {
			text: after.hints[after.hints.length - 1] ?? '',
			requirements: this.spec.requirements
				.filter((_, i) => after.slots[i] && !before.slots[i])
				.map((r) => r.item),
			room: after.room && !before.room ? this.spec.room : null
		};
	}

	/** Start from what is already known (earlier runs, or an admin). */
	reveal(clues: number): void {
		this.clues = Math.max(this.clues, Math.min(this.spec.clues.length, Math.floor(clues)));
	}

	reset(): void {
		this.clues = 0;
	}

	snapshot(): RiteSnapshot {
		return riteSnapshot(
			this.spec,
			this.clues,
			this.performed,
			this.resolved,
			this.fallen ? this.tomb : null
		);
	}

	/** Cells (cell keys) of the room it is held in. */
	get roomCells(): ReadonlySet<string> {
		return this.cells;
	}

	inRoom(position: Vec3): boolean {
		return this.cells.has(cellOf(position));
	}

	/** The holder: knows where, is there, and carries everything the rite needs. */
	canPerform(state: PlayerState): boolean {
		return (
			!this.performed &&
			this.roomKnown &&
			this.inRoom(state.position) &&
			carriesAll(state.inventory, this.spec.requirements)
		);
	}

	/**
	 * Laying what it left (RiteSpec.laid): fallen, not yet resolved, standing within reach of where
	 * the rite is performed, carrying it.
	 */
	canLay(state: PlayerState): boolean {
		const laid = this.spec.laid;
		if (!laid || !this.fallen || this.resolved || !this.tomb) return false;
		const [x, y, z] = this.tomb;
		const near = Math.hypot(state.position[0] - x, state.position[2] - z) <= laid.reach;
		return near && Math.abs(state.position[1] - y) < 2 && riteCount(state.inventory, laid.item) > 0;
	}

	/** The rite uses up what it needed. */
	take(state: PlayerState): void {
		for (const { item, count } of this.spec.requirements) takeForRite(state.inventory, item, count);
	}
}

/** Cells (as cell keys) each placement of a piece covers. */
function cellsOf(layout: MapLayout, pieces: Record<string, PieceDef>, id: string): Set<string> {
	const cells = new Set<string>();
	for (const placement of layout.placements) {
		const piece = pieces[placement.piece];
		if (placement.piece !== id || !piece) continue;
		for (const [x, z, level] of occupiedCells(piece, placement)) cells.add(cellKey(x, z, level));
	}
	return cells;
}

export function cellOf(position: Vec3): string {
	const [x, z] = worldCell(position[0], position[2]);
	return cellKey(x, z, Math.floor((position[1] + 0.5) / LEVEL_HEIGHT));
}
