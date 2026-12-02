import { DOORS, GATES } from '../../src/lib/content/doors.ts';
import { allStacks, held, removeItem } from '../../src/lib/shared/items/inventory.ts';
import { doorSeconds, firstKey } from '../../src/lib/shared/items/lootables.ts';
import type { DoorPlacement } from '../../src/lib/shared/map/types.ts';
import { aimRay } from '../../src/lib/shared/items/weapons.ts';
import { doorBox } from '../../src/lib/shared/map/doors.ts';
import { eyeHeight } from '../../src/lib/shared/player/simulate.ts';
import { log } from '../log.ts';
import { TICK_DT, type SessionContext, type SessionSystem } from './system.ts';

/**
 * Doors (docs/dev/fixed-map.md#doors): holding interact on a shut one (when no
 * floor item or crate is what interact would take) lifts the bar and pushes it open after
 * DOORS.openSeconds. It stays open, for everyone, and creatures can path through it from then on.
 * A locked gate (docs/dev/world.md#gates) takes a key (used up) or lockpicks in the hand, quietly,
 * each lock a chance to snap a pick; with neither, holding interact does nothing.
 *
 * A quest door (docs/dev/quests.md#what-quests-open: a door marker with a `quest` flag) is barred,
 * and only rattles, unless someone in the party has that flag (`MapLayout.flags`, from their quest
 * records at the descent); then it opens like any door, and once opened it is kept open.
 */
export class DoorSystem implements SessionSystem {
	/** Players who rattled a barred door with this hold, so a held button rattles it once. */
	private rattled = new Set<string>();

	constructor(private ctx: SessionContext) {}

	mapBuilt(): void {
		const flags = new Set(this.ctx.layout.flags ?? []);
		for (const door of this.ctx.layout.doors) {
			if (door.quest && !flags.has(door.quest)) this.ctx.doors.bar(door.id);
		}
	}

	step(): void {
		const ctx = this.ctx;
		for (const player of ctx.players.values()) {
			const s = player.state;
			const { origin, direction } = aimRay(s, eyeHeight(s));
			const door =
				ctx.canUseHands(player) &&
				player.lastInput?.interact &&
				!ctx.items.lookedAt(s, origin, direction) &&
				!ctx.crates.lookedAt(origin, direction)
					? ctx.doors.lookedAt(origin, direction)
					: null;
			if (!door || !ctx.doors.isBarred(door.id)) this.rattled.delete(player.id);
			else if (!this.rattled.has(player.id)) {
				this.rattled.add(player.id);
				ctx.events.push({
					kind: 'doorRattle',
					id: door.id,
					player: player.id,
					position: doorBox(door).center
				});
			}
			const seconds = door ? this.takes(door, s.inventory) : null;
			if (!door || seconds === null) {
				s.unbarring = 0;
				continue;
			}
			s.unbarring += TICK_DT;
			if (s.unbarring < seconds) continue;
			s.unbarring = 0;
			if (door.key) removeItem(s.inventory, door.key, 1);
			else if (door.kind === 'gate') this.unlock(s.inventory);
			if (!ctx.doors.open(door.id)) continue;
			ctx.events.push({
				kind: 'doorOpen',
				id: door.id,
				player: player.id,
				position: doorBox(door).center
			});
			if (locked(door)) this.keep();
			// Heard a long way down the stair and back through the level: creatures come to look.
			ctx.creatures.hear(door.position, door.kind === 'gate' ? GATES.noise : DOORS.noise, null);
			log.info(`${player.name} opened door ${door.id} in ${ctx.id.slice(0, 8)}`);
		}
	}

	/**
	 * Seconds it takes this player to open it, or null if they can't: barred, a locked door without
	 * its key, a gate without a key or picks (doorSeconds, which the client's prompt uses too).
	 */
	private takes(door: DoorPlacement, inv: Parameters<typeof allStacks>[0]): number | null {
		if (this.ctx.doors.isBarred(door.id)) return null;
		return doorSeconds(door, inv);
	}

	/** A gate opened: a key is used up, or else a pick may snap. */
	private unlock(inv: Parameters<typeof allStacks>[0]): void {
		const key = firstKey(inv);
		if (key) {
			removeItem(inv, key.item, 1);
			return;
		}
		const picks = held(inv);
		if (picks && Math.random() < GATES.snap) removeItem(inv, picks.item, 1);
	}

	/**
	 * Before anyone comes down: the locked doors and gates the host's earlier expeditions opened
	 * (by `doorKey`), open again: unlocked for good (docs/dev/persistence.md).
	 */
	remember(keys: string[]): void {
		const kept = new Set(keys);
		for (const door of this.ctx.layout.doors) {
			if (!locked(door) || !kept.has(doorKey(door))) continue;
			// Opened before, quest door or not: the catacombs remember it open.
			this.ctx.doors.unbar(door.id);
			this.ctx.doors.open(door.id);
		}
	}

	/** The locked doors open now, for the host's catacombs to keep (on a fixed map). */
	private keep(): void {
		if (!this.ctx.layout.map) return;
		const doors = this.ctx.layout.doors
			.filter((door) => locked(door) && this.ctx.doors.isOpen(door.id))
			.map(doorKey);
		this.ctx.hooks.onKeep?.({ doors });
	}

	admin = {
		openDoors: () => this.ctx.doors.openAll(),
		// The host's catacombs forget the locked doors opened: locked again from the next expedition.
		forgetDoors: () => {
			if (this.ctx.layout.map) this.ctx.hooks.onKeep?.({ doors: [] });
		}
	} satisfies SessionSystem['admin'];
}

/**
 * A door that takes something to open: a key (a locked door), a key or picks (a gate), or a quest
 * (a quest door). Opened, the host's catacombs keep it open.
 */
function locked(door: DoorPlacement): boolean {
	return !!door.key || door.kind === 'gate' || !!door.quest;
}

/**
 * How the catacombs name a door from one expedition to the next: its room and its marker there,
 * which stay put however the map's doors are numbered.
 */
export function doorKey(door: DoorPlacement): string {
	return `${door.piece}:${door.marker ?? door.id}`;
}
