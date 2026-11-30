import { SURVEY } from '../../src/lib/content/map/survey.ts';
import { tierLookup } from '../../src/lib/shared/map/doors.ts';
import { PLANS } from '../../src/lib/shared/map/plans.generated.ts';
import { blockAt, readPlan, sketchBlocks, type FloorPlan } from '../../src/lib/shared/map/plan.ts';
import {
	drawInto,
	shareSketches,
	sketchbookFor,
	sketchSpace,
	type SketchSpace
} from '../../src/lib/shared/map/sketch.ts';
import { MAPS } from '../../src/lib/content/map/under-parish.ts';
import type { Vec3 } from '../../src/lib/shared/map/types.ts';
import type { ItemStack } from '../../src/lib/shared/player/types.ts';
import { eyeHeight } from '../../src/lib/shared/player/simulate.ts';
import { log } from '../log.ts';
import { TICK_DT, type Player, type SessionContext, type SessionSystem } from './system.ts';

/**
 * The map (docs/dev/map.md), drawn in a sketchbook carried in the pack: what is drawn is kept in
 * the sketchbook itself (`ItemStack.sketch`), so it goes where the sketchbook goes. Held on the
 * map screen with the hands free. Sketching: standing still for SURVEY.sketchSeconds draws what
 * is around you. Showing: next to a teammate with a sketchbook of the same map (or a blank one),
 * SURVEY.shareSeconds draws each into the other. Each sketches or shows once per hold (-1 until
 * it is let go).
 */
export class SurveySystem implements SessionSystem {
	/** This map's floor plan (none on a generated map: nothing to draw). */
	plan: FloorPlan | null = null;
	/** The plan and where its sketches keep their blocks (`MapDef.frame`). */
	space: SketchSpace | null = null;
	private depthOf: (position: Vec3) => number | null = () => null;
	/** What each player was last sent (`survey`), so it goes again only when it changes. */
	private sent = new Map<string, string>();

	constructor(private ctx: SessionContext) {}

	mapBuilt(): void {
		const { layout, pieces } = this.ctx;
		const data = layout.map ? PLANS[layout.map] : undefined;
		const frame = layout.map ? MAPS[layout.map]?.frame : undefined;
		this.plan = data && frame ? readPlan(data) : null;
		this.space = this.plan && frame ? sketchSpace(this.plan, frame) : null;
		const tierOf = tierLookup(layout, pieces);
		this.depthOf = (position) => {
			const tier = tierOf(position);
			return tier === null ? null : tier + 1;
		};
		this.sent.clear();
	}

	/** The sketchbook a player would draw this map in, if they carry one that will do. */
	book(player: Player): ItemStack | null {
		const map = this.ctx.layout.map;
		return map && this.plan ? sketchbookFor(player.state.inventory, map) : null;
	}

	/** The block a position is in (on the depth it is on), or -1. */
	blockAt(position: Vec3): number {
		const depth = this.depthOf(position);
		if (!this.plan || depth === null) return -1;
		return blockAt(this.plan, depth, position[0], position[2]);
	}

	step(): void {
		for (const player of this.ctx.players.values()) {
			const s = player.state;
			const hold = player.lastInput?.survey ?? null;
			const able = this.ctx.canUseHands(player) && this.book(player) !== null;
			if (hold !== 'sketch') s.sketching = 0;
			else if (s.sketching >= 0) {
				const still = Math.hypot(s.velocity[0], s.velocity[2]) < SURVEY.stillSpeed;
				s.sketching = able && still ? s.sketching + TICK_DT : 0;
				if (s.sketching >= SURVEY.sketchSeconds) {
					s.sketching = -1;
					this.sketch(player);
				}
			}
			if (hold !== 'share') s.sharing = 0;
			else if (s.sharing >= 0) {
				const partner = able ? this.partner(player) : null;
				s.sharing = partner ? s.sharing + TICK_DT : 0;
				if (partner && s.sharing >= SURVEY.shareSeconds) {
					s.sharing = -1;
					this.show(player, partner);
				}
			}
			// Picked up, dropped, drawn in: whatever changed the map they would open, they are sent it.
			this.send(player);
		}
	}

	/** Draw what the player can see from where they stand into their sketchbook. */
	private sketch(player: Player): void {
		const ctx = this.ctx;
		const s = player.state;
		const book = this.book(player);
		const depth = this.depthOf(s.position);
		if (!book || !this.plan || depth === null) return;
		const eye: Vec3 = [s.position[0], s.position[1] + eyeHeight(s), s.position[2]];
		const blocks = sketchBlocks(this.plan, ctx.world, depth, s.position, eye, SURVEY.sketchRange);
		drawInto(book, ctx.layout.map!, blocks, this.space!);
		ctx.events.push({ kind: 'sketch', player: player.id, position: [...s.position] });
		ctx.creatures.hear(s.position, SURVEY.sketchNoise, player);
	}

	/** The nearest teammate on their feet, close enough and with a sketchbook, to show your map to. */
	private partner(player: Player): Player | null {
		const at = player.state.position;
		let best: Player | null = null;
		let bestDistance: number = SURVEY.shareRange;
		for (const other of this.ctx.players.values()) {
			const o = other.state;
			if (other === player || o.downed || o.dead || o.extracted || !this.book(other)) continue;
			const d = Math.hypot(o.position[0] - at[0], o.position[1] - at[1], o.position[2] - at[2]);
			if (d <= bestDistance) {
				best = other;
				bestDistance = d;
			}
		}
		return best;
	}

	/** Two sketchbooks shown to each other: both now have everything either had. */
	private show(player: Player, partner: Player): void {
		const a = this.book(player);
		const b = this.book(partner);
		if (!a || !b || !this.plan) return;
		shareSketches(a, b, this.ctx.layout.map!, this.space!);
		this.ctx.events.push({
			kind: 'showMap',
			player: player.id,
			with: partner.id,
			position: [...player.state.position]
		});
		log.info(`${player.name} showed their map to ${partner.name} in ${this.ctx.id.slice(0, 8)}`);
	}

	/**
	 * Draw these blocks into a player's sketchbook (the surveyor's map, shared with them). Returns
	 * how many were new to it; none without a sketchbook to draw in.
	 */
	reveal(player: Player, blocks: Iterable<number>): number {
		const book = this.book(player);
		if (!book || !this.plan) return 0;
		const added = drawInto(book, this.ctx.layout.map!, blocks, this.space!);
		this.send(player);
		return added;
	}

	/** Send a player their map if it changed since it was last sent. */
	private send(player: Player): void {
		const book = this.book(player);
		const message = {
			type: 'survey' as const,
			book: book !== null,
			drawn: book?.sketch?.drawn ?? ''
		};
		const key = `${message.book}|${message.drawn}`;
		if (this.sent.get(player.id) === key) return;
		this.sent.set(player.id, key);
		this.ctx.send(player, message);
	}

	joined(player: Player): void {
		this.sent.delete(player.id);
		this.send(player);
	}

	regenerated(): void {
		for (const player of this.ctx.players.values()) this.send(player);
	}

	admin = {
		revealMap: (player) => {
			if (this.plan) this.reveal(player, this.plan.blocks.keys());
		},
		clearMap: (player) => {
			const book = this.book(player);
			if (book) delete book.sketch;
			this.send(player);
		}
	} satisfies SessionSystem['admin'];
}
