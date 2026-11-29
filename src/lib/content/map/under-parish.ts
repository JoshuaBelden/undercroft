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
	/** Doors that stay shut, `<room>/<door marker>`: seams to rooms not built yet. */
	sealed: string[];
}

/** The Under-Parish: for now the way in (#150) and the first tunnel on from its last door. */
export const UNDER_PARISH: MapDef = {
	id: 'under-parish',
	name: 'Under-Parish',
	rooms: ASSEMBLIES.first_step,
	sealed: []
};
