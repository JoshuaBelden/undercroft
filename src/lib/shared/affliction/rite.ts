import type { RiteSpec } from '../../content/afflictions.ts';
import { ITEMS } from '../../content/items.ts';
import { allStacks, carriedCount, removeItem } from '../items/inventory.ts';
import { toWorld } from '../map/grid.ts';
import type { MapLayout, PieceDef, Vec3 } from '../map/types.ts';
import type { Inventory } from '../player/types.ts';
import type { RiteSnapshot } from './types.ts';

/**
 * Rite rules shared by the server (authoritative) and the client (prompt, rite overlay, the
 * Afflictions page). See docs/dev/rite.md.
 */

/**
 * What the quests done (`taught`: quest ids) have taught of the rite: their lines, in the order of
 * the rite's clues, and which requirements they name. Once every clue's quest is done nothing is
 * hidden, even a requirement no clue names.
 */
export function revealed(
	spec: RiteSpec,
	taught: ReadonlySet<string>
): { hints: string[]; slots: boolean[] } {
	const known = spec.clues.filter((clue) => taught.has(clue.quest));
	const done = known.length === spec.clues.length;
	const named = new Set(known.map((clue) => clue.reveals));
	return {
		hints: known.map((clue) => clue.text),
		slots: spec.requirements.map((r) => done || named.has(r.item))
	};
}

/** The rite as clients may see it: hidden slots are null. */
export function riteSnapshot(
	spec: RiteSpec,
	taught: ReadonlySet<string>,
	performed = false,
	resolved = false
): RiteSnapshot {
	const known = revealed(spec, taught);
	return {
		requirements: spec.requirements.map((r, i) =>
			known.slots[i] ? { item: r.item, count: r.count } : null
		),
		seconds: spec.seconds,
		reach: spec.reach,
		hints: known.hints,
		performed,
		resolved,
		gated: !!spec.begin
	};
}

/** Whether an inventory holds every (known) requirement. */
export function carriesAll(
	inv: Inventory,
	requirements: readonly ({ item: string; count: number } | null)[]
): boolean {
	return requirements.every((r) => r !== null && riteCount(inv, r.item) >= r.count);
}

/** How many of an item the rite counts as carried: the item, and what counts as it (`countsAs`). */
export function riteCount(inv: Inventory, item: string): number {
	let n = carriedCount(inv, item);
	for (const stack of allStacks(inv)) {
		const as = ITEMS[stack.item]?.countsAs;
		if (as?.item === item) n += as.count * stack.count;
	}
	return n;
}

/**
 * Use up `count` of an item for the rite: the item itself first, then as few of what counts as it
 * (a black candle) as make up the rest.
 */
export function takeForRite(inv: Inventory, item: string, count: number): void {
	let wanting = count - removeItem(inv, item, count);
	for (const stack of allStacks(inv)) {
		if (wanting <= 0) break;
		const as = ITEMS[stack.item]?.countsAs;
		if (as?.item !== item) continue;
		const need = Math.min(stack.count, Math.ceil(wanting / as.count));
		removeItem(inv, stack.item, need);
		wanting -= need * as.count;
	}
}

/** How far (m) above or below a rite site's marker the holder may stand: the same floor. */
const SITE_FLOOR = 2;

/** Every rite site in a map (docs/dev/rite.md#rite-sites): each room's `rite-*` markers. */
export function riteSites(layout: MapLayout, pieces: Record<string, PieceDef>): Vec3[] {
	return layout.placements.flatMap((placement) =>
		(pieces[placement.piece]?.rites ?? []).map((marker) => toWorld(placement, marker))
	);
}

/** The rite site a position is at (within `reach` across, on its floor), or null. */
export function siteAt(sites: readonly Vec3[], position: Vec3, reach: number): Vec3 | null {
	const [x, y, z] = position;
	return (
		sites.find(
			(site) => Math.hypot(site[0] - x, site[2] - z) <= reach && Math.abs(site[1] - y) < SITE_FLOOR
		) ?? null
	);
}
