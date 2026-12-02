import * as THREE from 'three';
import { loadModel } from '#lib/game/assets.ts';
import { applyLightmap, loadLightmap } from '#lib/game/rooms/roomModel.ts';
import { MAP_PIECES, placementNeighbours, placementsAround } from '#lib/shared/map/fixed.ts';
import type { MapLayout } from '#lib/shared/map/types.ts';

/**
 * How many joins away from the room you are in a room or passage is still drawn: the passage out,
 * the junction or room at its end, and the next passage on (a junction is seen through).
 */
const DRAW_HOPS = 3;

/**
 * Draws the fixed map (docs/dev/fixed-map.md): each room the layout places, as built, lit by its
 * baked lightmap. Rooms are a few big models each, so each is added as it is and never moves.
 *
 * Only what is near is drawn (`showAround`): the room you are in and those within DRAW_HOPS joins
 * of it (`placementNeighbours`); everything when you are in none (the map view).
 */
export class MapRenderer {
	readonly root = new THREE.Group();
	private buildId = 0;
	/** Each placement's model, by its index in the layout. */
	private models: THREE.Object3D[] = [];
	private neighbours: number[][] = [];
	/** The placement drawn around (null: everything is drawn). */
	private around: number | null = null;

	constructor() {
		this.root.name = 'map';
	}

	async build(layout: MapLayout): Promise<void> {
		const id = ++this.buildId;
		const models = await Promise.all(
			layout.placements.map(async (placement) => {
				const def = MAP_PIECES[placement.piece];
				if (!def) throw new Error(`Unknown room "${placement.piece}"`);
				const [model, lightmap] = await Promise.all([
					loadModel(def.url),
					def.lightmap ? loadLightmap(def.lightmap.url) : Promise.resolve(null)
				]);
				applyLightmap(model, lightmap);
				model.position.set(...placement.position);
				model.rotation.y = (placement.rotation * Math.PI) / 2;
				model.traverse((object) => {
					if (object instanceof THREE.Mesh) object.castShadow = object.receiveShadow = true;
					// Part of a room: lit by its lightmap (or the headlamp alone), never by the probes.
					object.userData.room = true;
				});
				// The map doesn't move: no need to recompute the matrices every frame.
				model.updateMatrixWorld(true);
				model.traverse((object) => (object.matrixAutoUpdate = false));
				return model;
			})
		);
		// A newer build started while this one was loading.
		if (id !== this.buildId) return;
		this.clearMeshes();
		this.models = models;
		this.neighbours = placementNeighbours(layout, MAP_PIECES);
		this.root.add(...models);
		const around = this.around;
		this.around = null;
		this.showAround(around);
	}

	/**
	 * Draw only the rooms and passages near this placement (its index in the layout); null draws
	 * everything.
	 */
	showAround(index: number | null): void {
		if (index === this.around) return;
		this.around = index;
		const shown =
			index === null || this.neighbours.length === 0
				? null
				: placementsAround(this.neighbours, index, DRAW_HOPS);
		this.models.forEach((model, i) => (model.visible = !shown || shown.has(i)));
	}

	clear(): void {
		this.buildId++;
		this.around = null;
		this.clearMeshes();
	}

	/** The room models are clones from the asset cache: their geometry stays there. */
	private clearMeshes(): void {
		this.root.clear();
		this.models = [];
		this.neighbours = [];
	}
}
