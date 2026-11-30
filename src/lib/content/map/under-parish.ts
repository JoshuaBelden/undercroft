import { ASSEMBLIES } from '../../shared/map/maps.generated.ts';
import type { MapRoom } from '../../shared/map/types.ts';

export type { MapRoom };

/**
 * A fixed map: its rooms (built from art/export/rooms, ROOMS in rooms.generated.ts) and where each
 * stands, as its assembly file places them (art/blender/maps/<assembly>.blend, written out by
 * scripts/blender/map/first_step.py; ASSEMBLIES in maps.generated.ts). The server lays every
 * expedition out from this; nothing is generated. See docs/dev/fixed-map.md.
 */
export interface MapDef {
	id: string;
	/** As players see it, without "the" (the map screen's Under-Parish). */
	name: string;
	rooms: MapRoom[];
	/** The room expeditions start in (its spawn markers): the Sewer, the one way in. */
	start: string;
	/** Doors that stay shut, `<room>/<door marker>`: seams to rooms not built yet. */
	sealed: string[];
}

/**
 * The Under-Parish: every room of its three depths, joined (scripts/blender/map/layout.py). Its ways
 * out: the Sewer's ladder, the Charnel House's church stair and the Smugglers' Cellar's tunnel on
 * depth 1, the Family Mausoleum's stair on depth 2; none on depth 3.
 */
export const UNDER_PARISH: MapDef = {
	id: 'under-parish',
	name: 'Under-Parish',
	rooms: ASSEMBLIES.first_step,
	start: 'sewer',
	sealed: []
};
