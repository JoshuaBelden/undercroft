import { ASSEMBLIES } from '../../shared/map/maps.generated.ts';
import type { SketchFrame } from '../../shared/map/sketch.ts';
import type { MapRoom } from '../../shared/map/types.ts';
import type { RoomKind } from '../lootables.ts';

export type { MapRoom };

/**
 * What a room is called: its banner as you walk in (`title`, and `line` under it), the name under
 * the minimap and on the map page. A `minor` place (a junction) is named but has no banner.
 */
export interface RoomTitle {
	title: string;
	line?: string;
	minor?: boolean;
}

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
	/** Each room's name, by room; the passages have none. */
	titles: Record<string, RoomTitle>;
	/**
	 * Where its sketches keep their blocks (docs/dev/map.md#the-sketchbook): fixed for good, room
	 * to spare round the map, so a rebuilt map leaves every sketch where it was drawn.
	 */
	frame: SketchFrame;
	/**
	 * What kind of room each is, for loot that belongs in some rooms and not others
	 * (`LootEntry.rooms`, docs/dev/lootables.md#room-tagged-loot). None for a passage or junction.
	 */
	kinds: Record<string, RoomKind[]>;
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
	sealed: [],
	// 384 m square on each depth, round the map's blocks (bx -29..28, bz -1..62 when it was set).
	frame: { bx: -48, bz: -16, size: 96, depths: 3 },
	kinds: {
		// The Storeroom is in the Sewer's room.
		sewer: ['parish'],
		'parish-walk': ['parish'],
		'charnel-house': ['parish', 'ossuary'],
		'priests-crypt': ['parish', 'chapel', 'crypt'],
		vestry: ['parish', 'chapel'],
		'smugglers-cellar': ['smugglers'],
		'pump-room': ['works', 'water'],
		'survey-station': ['explorers'],
		'explorers-camp': ['explorers'],
		'bone-well-rim': ['ossuary'],
		'bone-well-gallery': ['ossuary'],
		'explorers-crack': ['explorers'],
		'ossuary-hall': ['ossuary'],
		'sorting-vault': ['ossuary', 'vermin'],
		'burial-gallery': ['crypt'],
		'family-mausoleum': ['crypt'],
		'plague-pit': ['ossuary'],
		'webbed-gallery': ['crypt', 'vermin'],
		'rat-warren': ['vermin'],
		'sunken-ossuary': ['ossuary', 'crypt'],
		sinkhole: ['quarry'],
		'broken-stair': ['quarry'],
		'stone-shaft': ['quarry', 'works'],
		'bone-well-floor': ['ossuary'],
		'quarry-gallery': ['quarry'],
		'quarrymens-lodge': ['quarry', 'works'],
		cistern: ['water'],
		'drowned-chapel': ['chapel', 'water'],
		'hoist-shaft': ['quarry', 'works'],
		'saints-crypt': ['chapel', 'crypt'],
		'lower-chapel': ['chapel', 'quarry']
	},
	titles: {
		// The way in.
		sewer: { title: 'The Sewer', line: 'The one way in' },
		// Depth 1: the Parish.
		'parish-walk': { title: 'The Parish Walk', line: 'The lit heart of the Parish' },
		'charnel-house': { title: 'The Charnel House', line: 'Where the dead were made ready' },
		'priests-crypt': { title: "The Priests' Crypt", line: 'The parish buried its own here' },
		vestry: { title: 'The Vestry', line: 'Where the priests made ready' },
		'smugglers-cellar': { title: "Smugglers' Cellar", line: 'The wine went first' },
		'pump-room': { title: 'The Pump Room', line: 'It kept the crypts dry, once' },
		'survey-station': { title: 'Survey Station', line: 'Every map a little wrong' },
		'explorers-camp': { title: "Explorers' Camp", line: 'Where the crypts meet the quarries' },
		'bone-well-rim': { title: 'The Bone Well', line: 'Tipped down from here' },
		'pump-lane-cross': { title: 'Pump Lane', minor: true },
		'bearers-tee': { title: "Bearers' Turn", minor: true },
		'culvert-tee': { title: 'The Culvert', minor: true },
		'lamplighters-cross': { title: "Lamplighters' Cross", minor: true },
		// Depth 2: the Ossuary.
		'bone-well-gallery': { title: 'The Bone Well', line: 'Halfway down the spine' },
		'explorers-crack': { title: "The Explorers' Crack", line: 'Somebody went down first' },
		'ossuary-hall': { title: 'Ossuary Hall', line: 'The dead, arranged' },
		'sorting-vault': { title: 'The Sorting Vault', line: 'Where the chute let them fall' },
		'burial-gallery': { title: 'Burial Gallery', line: 'Paid for, and remembered' },
		'family-mausoleum': { title: 'Family Mausoleum', line: 'Behind the iron gate' },
		'plague-pit': { title: 'Plague Pit', line: 'Too many to name' },
		'webbed-gallery': { title: 'Webbed Gallery', line: 'Abandoned, then taken' },
		'rat-warren': { title: 'Rat Warren', line: 'They chewed their own way through' },
		'sunken-ossuary': { title: 'Sunken Ossuary', line: 'Nobody wrote it down' },
		'mourners-tee': { title: "Mourners' Turn", minor: true },
		'bearers-cross': { title: "Bearers' Cross", minor: true },
		// Depth 3: the Quarries and the water.
		sinkhole: { title: 'The Sinkhole', line: 'Where the streets fell in' },
		'broken-stair': { title: 'Broken Stair', line: 'It ends in the air' },
		'stone-shaft': { title: 'The Stone Shaft', line: 'Stone went up; you came down' },
		'bone-well-floor': { title: 'The Bone Well', line: 'The bottom of the spine' },
		'quarry-gallery': { title: 'Quarry Gallery', line: 'Rows of pillars, holding up the city' },
		'quarrymens-lodge': { title: "Quarrymen's Lodge", line: 'A lantern left burning' },
		cistern: { title: 'The Cistern', line: 'Black water, and things in it' },
		'drowned-chapel': { title: 'Drowned Chapel', line: 'Flooded to the pews' },
		'hoist-shaft': { title: 'The Hoist Shaft', line: 'The long way up' },
		'saints-crypt': { title: "Saints' Crypt", line: 'Hidden in a time of persecution' },
		'lower-chapel': { title: 'The Lower Chapel', line: 'Built for the quarrymen' },
		'carters-tee': { title: "Carters' Turn", minor: true }
	}
};

/** The fixed maps by id (`MapLayout.map`). */
export const MAPS: Record<string, MapDef> = { [UNDER_PARISH.id]: UNDER_PARISH };
