import { Candles as CandleModels } from '#lib/game/map/Candles.ts';
import { MAP_PIECES } from '#lib/shared/map/fixed.ts';
import type { MapLayout } from '#lib/shared/map/types.ts';
import type { PlayContext, PlayFeature } from './feature.ts';

/**
 * Candles standing in the map (docs/dev/fixed-map.md#what-a-rooms-markers-do): the start room's, lit for
 * the party as they gather, fading out once they have gone on down.
 */
export class Candles implements PlayFeature {
	private models = new CandleModels();

	constructor(private ctx: PlayContext) {
		ctx.engine.scene.add(this.models.root);
	}

	mapLoaded(layout: MapLayout): void {
		this.models.build(layout, MAP_PIECES);
	}

	update(delta: number): void {
		this.models.update(delta, this.ctx.engine.camera);
	}

	clear(): void {
		this.models.clear();
	}

	dispose(): void {
		this.models.dispose();
		this.models.root.removeFromParent();
	}
}
