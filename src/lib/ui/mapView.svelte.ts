import { SURVEY } from '#lib/content/map/survey.ts';
import { settings } from '#lib/settings/settings.svelte.ts';
import type { SketchMap } from '#lib/shared/map/plan.ts';
import type { SurveyHold } from '#lib/shared/player/types.ts';
import type { SketchContent } from './mapSketch.ts';

/**
 * Where the map page is looking (docs/dev/map.md): the depth shown, the point in the middle, the
 * zoom, and whether it follows you. Shared by the page (MapPane) and its buttons in the menu's
 * header (MapTools). It opens on your depth, centred on you.
 */
export class MapView {
	depth = $state(1);
	centre = $state({ x: 0, z: 0 });
	/** Keep you in the middle until the page is dragged away. */
	follow = $state(true);
	zoom = $state(clampZoom(settings.interface.mapZoom));
	/** What the controller holds down: X sketches, Y shows (the menu's holding). */
	padHold = $state<SurveyHold>(null);

	constructor(
		private map: () => SketchMap,
		private self: () => SketchContent['self']
	) {
		const start = self();
		this.depth = start?.depth ?? map().depths[0] ?? 1;
		this.centre = { x: start?.x ?? 0, z: start?.z ?? 0 };
	}

	/** Position of the depth shown in the map's list of depths. */
	get index(): number {
		return this.map().depths.indexOf(this.depth);
	}

	get first(): boolean {
		return this.index <= 0;
	}

	get last(): boolean {
		return this.index < 0 || this.index >= this.map().depths.length - 1;
	}

	/** -1: the depth above; 1: the one below. */
	changeDepth(by: -1 | 1): void {
		const next = this.map().depths[this.index + by];
		if (next === undefined) return;
		this.depth = next;
		this.follow = this.depth === this.self()?.depth;
	}

	zoomBy(factor: number): void {
		this.zoom = clampZoom(this.zoom * factor);
	}

	/** The menu's X and Y buttons, held and let go. */
	holding(button: 'x' | 'y', down: boolean): void {
		const hold: SurveyHold = button === 'x' ? 'sketch' : 'share';
		if (down) this.padHold = hold;
		else if (this.padHold === hold) this.padHold = null;
	}

	/** Back to your depth, centred on you. */
	findMe(): void {
		const self = this.self();
		if (!self) return;
		this.depth = self.depth;
		this.follow = true;
	}
}

export function clampZoom(value: number): number {
	return Math.max(SURVEY.zoom.min, Math.min(SURVEY.zoom.max, value || SURVEY.zoom.initial));
}
