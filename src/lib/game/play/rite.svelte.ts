import { carriesAll, riteCount, riteSites, siteAt } from '#lib/shared/affliction/rite.ts';
import type { RiteSnapshot } from '#lib/shared/affliction/types.ts';
import type { GameEvent } from '#lib/shared/items/types.ts';
import { MAP_PIECES } from '#lib/shared/map/fixed.ts';
import type { MapLayout, Vec3 } from '#lib/shared/map/types.ts';
import type { PlayerState } from '#lib/shared/player/types.ts';
import type { PlayContext, PlayFeature, Prompt, TickMessage } from './feature.ts';
import { keyPrompt } from './prompt.ts';

/** Someone carrying a thing the rite needs. */
export interface RiteCarrier {
	name: string;
	count: number;
	self: boolean;
}

/**
 * The rite (docs/dev/rite.md): what is known of it so far and who carries each requirement (the
 * rite panel and the menu's Rite tab), performing it at a rite site, and the banners of the rite
 * and of putting down what it summoned.
 */
export class Rite implements PlayFeature {
	/** The rite as known so far; null on the surface. */
	known = $state<RiteSnapshot | null>(null);
	/** Who carries each requirement, in the order of `known.requirements`. */
	carriers = $state<RiteCarrier[][]>([]);
	/** Whether the rite was being performed last frame (to ring its bell once). */
	private performing = false;
	/** Every rite site in the map (docs/dev/rite.md#rite-sites). */
	sites: Vec3[] = [];

	constructor(
		private ctx: PlayContext,
		/** The Affliction's name, for the banners. */
		private afflictionName: () => string,
		/** Whether this player may begin a rite that is a quest's (RiteSpec.begin). */
		private mayBegin: () => boolean = () => true
	) {}

	mapLoaded(layout: MapLayout): void {
		this.sites = riteSites(layout, MAP_PIECES);
	}

	tick(tick: TickMessage): void {
		if (JSON.stringify(tick.affliction.rite) !== JSON.stringify(this.known)) {
			this.known = tick.affliction.rite;
		}
	}

	event(event: GameEvent): void {
		const { sounds, ui } = this.ctx;
		const name = this.afflictionName();
		if (event.kind === 'rite') {
			sounds.play('rite.perform');
			ui.banner('The rite is done', `Something answers it. Put ${name || 'it'} down.`);
		} else if (event.kind === 'resolved') {
			sounds.play('rite.resolve');
			ui.banner('Bound', `${name || 'The Affliction'} is bound again. Now get out.`);
		}
	}

	/**
	 * At a rite site, carrying all it needs (and sent for it, for a quest's rite): hold interact to
	 * perform it.
	 */
	prompt(state: PlayerState): Prompt | null {
		const rite = this.known;
		if (!rite) return null;
		if (
			rite.performed ||
			!siteAt(this.sites, state.position, rite.reach) ||
			!carriesAll(state.inventory, rite.requirements) ||
			(rite.gated && !this.mayBegin())
		) {
			return null;
		}
		return keyPrompt(
			'interact',
			rite.gated ? 'to begin the rite' : 'to perform the rite',
			state.performing / rite.seconds
		);
	}

	/**
	 * Where the compass points (`Bearings`): every rite site, once this player carries everything the
	 * rite needs and it is still to be done; else null.
	 */
	sitesWanted(state: PlayerState | null): Vec3[] | null {
		const rite = this.known;
		if (!rite || !state || rite.performed || rite.resolved) return null;
		return carriesAll(state.inventory, rite.requirements) ? this.sites : null;
	}

	self(state: PlayerState): void {
		if (state.performing > 0 && !this.performing) this.ctx.sounds.play('rite.begin');
		this.performing = state.performing > 0;
	}

	update(delta: number): void {
		this.ctx.map.update(delta);
		if (!this.known) return;
		const now = this.whoCarries(this.ctx.player.state);
		if (JSON.stringify(now) !== JSON.stringify(this.carriers)) this.carriers = now;
	}

	/** Who carries each thing the rite needs, for the rite overlay. */
	private whoCarries(state: PlayerState | null): RiteCarrier[][] {
		const everyone = [
			...(state ? [{ name: 'you', state, self: true }] : []),
			...this.ctx.remote.players().map((one) => ({ ...one, self: false }))
		];
		return (this.known?.requirements ?? []).map((requirement) =>
			requirement
				? everyone
						.map((one) => ({
							name: one.name,
							self: one.self,
							count: riteCount(one.state.inventory, requirement.item)
						}))
						.filter((carrier) => carrier.count > 0)
				: []
		);
	}

	clear(): void {
		this.known = null;
		this.performing = false;
	}
}
