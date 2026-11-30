import { SURVEY } from '#lib/content/map/survey.ts';
import { MAPS } from '#lib/content/map/under-parish.ts';
import { tierLookup } from '#lib/shared/map/doors.ts';
import { MAP_PIECES } from '#lib/shared/map/fixed.ts';
import { blockAt, sketchMap, type SketchMap } from '#lib/shared/map/plan.ts';
import { PLANS } from '#lib/shared/map/plans.generated.ts';
import { drawnBlocks, sketchSpace, type SketchSpace } from '#lib/shared/map/sketch.ts';
import type { GameEvent, MarkSnapshot } from '#lib/shared/items/types.ts';
import type { MapLayout, Vec3 } from '#lib/shared/map/types.ts';
import type { PlayerState, SurveyHold } from '#lib/shared/player/types.ts';
import type { ServerMessage } from '#lib/shared/protocol.ts';
import type { SketchContent } from '#lib/ui/mapSketch.ts';
import type { PlayContext, PlayFeature, Prompt } from './feature.ts';

/** Milliseconds between the pencil's scratches while a sketch is under way. */
const SKETCH_SCRATCH = 700;

/** The map screen's view: you on it, the holds (0..1, 1 once done) and who you could show it. */
export interface MapView {
	self: SketchContent['self'];
	sketch: number;
	share: number;
	partner: string | null;
}

/**
 * Your own map (docs/dev/map.md): the map's floor plan, what is drawn in the sketchbook you carry
 * (the server sends it as it changes), you on it, and the map screen's view while it is open.
 * Opening it needs a sketchbook of this map, or a blank one.
 */
export class Survey implements PlayFeature {
	/** The map as the page draws it; null on a map with no plan. */
	map = $state.raw<SketchMap | null>(null);
	/** A byte per block of the plan, 1 where drawn (a new array each time it changes). */
	drawn = $state.raw<Uint8Array>(new Uint8Array(0));
	/** While the map is open: you on it, how far the holds have got, and who you could show it. */
	view = $state<MapView>({ self: null, sketch: 0, share: 0, partner: null });
	/** Where you are on the map, every frame, open or not (the minimap). */
	place = $state.raw<SketchContent['self']>(null);
	/** Carrying a sketchbook this map can be drawn in: there is a map to open. */
	hasNotebook = $state(false);
	/** The menu's Map tab is showing (the play page says so each frame). */
	open = false;
	/** Until when (ms) the HUD says there is no sketchbook, after the map key was pressed without one. */
	private noNotebookUntil = 0;
	private depthOf: (position: Vec3) => number | null = () => null;
	/** Where this map's sketches keep their blocks (`MapDef.frame`). */
	private space: SketchSpace | null = null;
	/** When (ms) each player sketching next scratches, while they hold Sketch. */
	private scratchAt: Record<string, number> = {};

	constructor(private ctx: PlayContext) {}

	mapLoaded(layout: MapLayout): void {
		const def = layout.map ? MAPS[layout.map] : undefined;
		this.map = def ? sketchMap(layout, MAP_PIECES, PLANS[def.id], def.titles) : null;
		this.space = this.map && def ? sketchSpace(this.map.plan, def.frame) : null;
		this.drawn = new Uint8Array(this.map?.plan.blocks.length ?? 0);
		const tierOf = tierLookup(layout, MAP_PIECES);
		this.depthOf = (position) => {
			const tier = tierOf(position);
			return tier === null ? null : tier + 1;
		};
	}

	message(message: ServerMessage): void {
		if (message.type !== 'survey') return;
		this.hasNotebook = message.book;
		if (!this.space) return;
		this.drawn = drawnBlocks({ map: '', drawn: message.drawn }, this.space);
	}

	/** Whether where you stand is drawn in your sketchbook (the minimap shows then). */
	get hereDrawn(): boolean {
		const self = this.place;
		if (!this.hasNotebook || !this.map || !self) return false;
		const block = blockAt(this.map.plan, self.depth, self.x, self.z);
		return block >= 0 && this.drawn[block] === 1;
	}

	/** Chalk marks, each with the depth it is on. */
	chalk(marks: readonly MarkSnapshot[]): SketchContent['marks'] {
		return marks.map((mark) => ({ mark, depth: this.depthOf(mark.position) }));
	}

	/** The map key pressed: false (and the HUD says why for a moment) without a sketchbook. */
	canOpen(): boolean {
		if (this.hasNotebook) return true;
		this.noNotebookUntil = performance.now() + 2500;
		return false;
	}

	/** What the map screen is holding (sketch, share or nothing): the server counts it. */
	hold(hold: SurveyHold): void {
		this.ctx.player.survey = hold;
	}

	/** First of all the prompts, for a moment after the map key found no sketchbook. */
	prompt(): Prompt | null {
		if (performance.now() < this.noNotebookUntil) {
			return { prompt: 'No sketchbook to draw a map in', progress: 0 };
		}
		return null;
	}

	event(event: GameEvent): void {
		const { sounds, client } = this.ctx;
		const self = client.playerId;
		// The pencil scratches all the while a sketch is made (`scribble`); the pages turn once.
		// Your own in your hands; someone else's heard from where they are.
		if (event.kind === 'showMap') {
			if (event.player === self || event.with === self) sounds.play('map.show');
			else sounds.playAt('map.show', event.position, 1, 2);
		}
	}

	self(state: PlayerState): void {
		this.place = this.whereabouts(state);
		this.scribble(state);
		// Going down closes the menu; the sketchbook gone from the pack takes the Map tab away.
		if (!this.open || state.downed || !this.hasNotebook) return;
		this.view = this.screenView(state);
	}

	/**
	 * The pencil, every SKETCH_SCRATCH while someone's sketch is under way (`sketching` counting
	 * up): yours in your hands, a teammate's where they stand.
	 */
	private scribble(state: PlayerState): void {
		const { sounds, client, remote } = this.ctx;
		const now = performance.now();
		const sketchers: [string, PlayerState][] = [[client.playerId ?? '', state]];
		for (const other of remote.players()) sketchers.push([other.id, other.state]);
		for (const [id, s] of sketchers) {
			if (s.sketching <= 0) {
				delete this.scratchAt[id];
				continue;
			}
			if (now < (this.scratchAt[id] ?? 0)) continue;
			this.scratchAt[id] = now + SKETCH_SCRATCH;
			if (s === state) sounds.play('map.sketch');
			else sounds.playAt('map.sketch', s.position, 1, 2);
		}
	}

	private whereabouts(state: PlayerState): SketchContent['self'] {
		const { player } = this.ctx;
		const feet = player.feetPosition() ?? state.position;
		const depth = this.depthOf(feet);
		if (depth === null) return null;
		return { x: feet[0], z: feet[2], depth, yaw: player.look().yaw };
	}

	private screenView(state: PlayerState): MapView {
		const { remote } = this.ctx;
		const progress = (seconds: number, of: number) => (seconds < 0 ? 1 : Math.min(1, seconds / of));
		let partner: string | null = null;
		let nearest: number = SURVEY.shareRange;
		for (const other of remote.players()) {
			const o = other.state;
			if (o.downed || o.dead) continue;
			const d = Math.hypot(
				o.position[0] - state.position[0],
				o.position[1] - state.position[1],
				o.position[2] - state.position[2]
			);
			if (d <= nearest) {
				nearest = d;
				partner = other.name;
			}
		}
		return {
			self: this.place,
			sketch: progress(state.sketching, SURVEY.sketchSeconds),
			share: progress(state.sharing, SURVEY.shareSeconds),
			partner
		};
	}

	clear(): void {
		this.map = null;
		this.drawn = new Uint8Array(0);
		this.place = null;
		this.space = null;
		this.hasNotebook = false;
	}
}
