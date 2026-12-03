/**
 * The explorer's wardrobe: the bodies, their faces and sliders, and the hair and clothes a player
 * dresses them in. Each body has its own pieces, fitted to it, from Character Creator 5
 * (scripts/cc5/<body>.json, scripts/blender/wardrobe_cc5.py). See docs/dev/player.md#the-look.
 */

/** Where a piece is worn; one piece per slot. */
export const WEAR_SLOTS = ['hair', 'shirt', 'pants', 'jacket', 'boots'] as const;
export type WearSlot = (typeof WEAR_SLOTS)[number];

/**
 * The slots an explorer is dressed in until told otherwise: hair, a shirt, pants and boots, not an
 * outer layer. Any slot can be left empty.
 */
export const DRESSED_SLOTS: ReadonlySet<WearSlot> = new Set(['hair', 'shirt', 'pants', 'boots']);

export interface WearDef {
	label: string;
	slot: WearSlot;
	/**
	 * Its bit in the body's `_HIDE` vertex attribute: the body under it is not drawn while it is
	 * worn. Set by `HIDE_BITS` in wardrobe_cc5.py: garments from 1, in the body's json order.
	 * None: it hides nothing (hair).
	 */
	hideBit?: number;
	/** A dress: worn in the shirt slot, it takes the pants slot too (`wearing`). */
	dress?: boolean;
}

/**
 * A slider: a shape key at each end (`<id>-neg`, `<id>-pos`), weighted by how far it is pushed
 * that way. One with no `neg` end goes from 0 (the body as made) to 1.
 */
export interface SliderDef {
	id: string;
	label: string;
	/** Which group it is shown in. */
	part: 'face' | 'body';
	/** How far each end's shape key goes at the slider's end (1: all of it); absent, no such end. */
	neg?: number;
	pos?: number;
}

export interface BodyDef {
	label: string;
	/** How many faces: 0 is the body's own, n its shape key `face-<n>`. */
	faces: number;
	sliders: readonly SliderDef[];
	/** Every piece made for it: its id is its file, `shared/player/<body>/<id>.glb`. */
	wear: Readonly<Record<string, WearDef>>;
}

/** The male's pieces, as scripts/cc5/male.json lists them (hide bits: wardrobe_cc5.py). */
const MALE_WEAR = {
	'hair-short': { label: 'Short', slot: 'hair' },
	'hair-slick': { label: 'Slicked back', slot: 'hair' },
	'hair-blowback': { label: 'Blowback', slot: 'hair' },
	'hair-side-part': { label: 'Side part', slot: 'hair' },
	'hair-wavy': { label: 'Wavy', slot: 'hair' },
	'hair-shoulder': { label: 'Shoulder length', slot: 'hair' },
	'hair-curtains': { label: 'Curtains', slot: 'hair' },
	'shirt-sweater': { label: 'Sweater', slot: 'shirt', hideBit: 1 },
	'shirt-open': { label: 'Open shirt', slot: 'shirt', hideBit: 2 },
	'shirt-plaid': { label: 'Plaid shirt', slot: 'shirt', hideBit: 3 },
	'shirt-denim': { label: 'Denim shirt', slot: 'shirt', hideBit: 4 },
	'shirt-tank': { label: 'Tank top', slot: 'shirt', hideBit: 5 },
	'pants-jeans': { label: 'Jeans', slot: 'pants', hideBit: 6 },
	'pants-biker': { label: 'Biker jeans', slot: 'pants', hideBit: 7 },
	'pants-trousers': { label: 'Trousers', slot: 'pants', hideBit: 8 },
	'pants-work': { label: 'Work trousers', slot: 'pants', hideBit: 9 },
	'pants-shorts': { label: 'Shorts', slot: 'pants', hideBit: 10 },
	'jacket-trench': { label: 'Trench coat', slot: 'jacket', hideBit: 11 },
	'jacket-coat': { label: 'Long coat', slot: 'jacket', hideBit: 12 },
	'jacket-vest': { label: 'Biker vest', slot: 'jacket', hideBit: 13 },
	'jacket-padded': { label: 'Padded jacket', slot: 'jacket', hideBit: 14 },
	'boots-biker': { label: 'Biker boots', slot: 'boots', hideBit: 15 },
	'boots-work': { label: 'Work boots', slot: 'boots', hideBit: 16 },
	'boots-sneakers': { label: 'Sneakers', slot: 'boots', hideBit: 17 }
} as const satisfies Record<string, WearDef>;

/** The female's pieces, as scripts/cc5/female.json lists them (hide bits: wardrobe_cc5.py). */
const FEMALE_WEAR = {
	'hair-ponytail': { label: 'Ponytail', slot: 'hair' },
	'hair-bun': { label: 'Bun', slot: 'hair' },
	'hair-chic-bun': { label: 'Loose bun', slot: 'hair' },
	'hair-shoulder': { label: 'Shoulder length', slot: 'hair' },
	'hair-bob': { label: 'Bob', slot: 'hair' },
	'hair-wavy-bob': { label: 'Wavy bob', slot: 'hair' },
	'hair-curtains': { label: 'Curtains', slot: 'hair' },
	'hair-side-part': { label: 'Side part', slot: 'hair' },
	'hair-braid': { label: 'Braid', slot: 'hair' },
	'hair-wavy': { label: 'Wavy', slot: 'hair' },
	'shirt-tee': { label: 'T-shirt', slot: 'shirt', hideBit: 1 },
	'shirt-fitted': { label: 'Fitted shirt', slot: 'shirt', hideBit: 2 },
	'shirt-turtleneck': { label: 'Turtleneck', slot: 'shirt', hideBit: 3 },
	'shirt-sweater': { label: 'Sweater', slot: 'shirt', hideBit: 4 },
	'pants-slim': { label: 'Slim trousers', slot: 'pants', hideBit: 5 },
	'pants-jeans': { label: 'Jeans', slot: 'pants', hideBit: 6 },
	'pants-biker': { label: 'Biker jeans', slot: 'pants', hideBit: 7 },
	'pants-work': { label: 'Work trousers', slot: 'pants', hideBit: 8 },
	'jacket-trench': { label: 'Trench coat', slot: 'jacket', hideBit: 9 },
	'jacket-coat': { label: 'Long coat', slot: 'jacket', hideBit: 10 },
	'jacket-leather': { label: 'Leather jacket', slot: 'jacket', hideBit: 11 },
	'boots-laced': { label: 'Laced boots', slot: 'boots', hideBit: 12 },
	'boots-hiking': { label: 'Hiking boots', slot: 'boots', hideBit: 13 },
	'boots-black': { label: 'Black boots', slot: 'boots', hideBit: 14 },
	'boots-work': { label: 'Work boots', slot: 'boots', hideBit: 15 },
	'pants-shorts': { label: 'Denim shorts', slot: 'pants', hideBit: 16 },
	'pants-skirt': { label: 'Skirt', slot: 'pants', hideBit: 17 },
	'dress-plain': { label: 'Dress', slot: 'shirt', hideBit: 18, dress: true },
	'dress-halter': { label: 'Halter dress', slot: 'shirt', hideBit: 19, dress: true },
	// Open down the front: a long tunic, worn over pants.
	'dress-huntress': { label: 'Hunting tunic', slot: 'shirt', hideBit: 20 }
} as const satisfies Record<string, WearDef>;

/** The face sliders, the same on both bodies (each body's json gives their morphs). */
const FACE_SLIDERS: readonly SliderDef[] = [
	{ id: 'jaw', label: 'Jaw', part: 'face', neg: 1, pos: 1 },
	{ id: 'chin', label: 'Chin', part: 'face', neg: 1, pos: 1 },
	{ id: 'nose-width', label: 'Nose width', part: 'face', neg: 1, pos: 1 },
	{ id: 'nose-length', label: 'Nose length', part: 'face', neg: 1, pos: 1 },
	{ id: 'cheekbones', label: 'Cheekbones', part: 'face', neg: 1, pos: 1 },
	{ id: 'lips', label: 'Lips', part: 'face', neg: 1, pos: 1 }
];

/** The female's sliders, as scripts/cc5/female.json lists them. */
const FEMALE_SLIDERS: readonly SliderDef[] = [
	...FACE_SLIDERS,
	// CC5's heavy morph goes a long way (16 cm at the belly): kept to the first part of it.
	{ id: 'build', label: 'Build', part: 'body', neg: 1, pos: 0.6 },
	{ id: 'muscle', label: 'Muscle', part: 'body', pos: 1 },
	{ id: 'shoulders', label: 'Shoulders', part: 'body', neg: 1, pos: 1 },
	{ id: 'hips', label: 'Hips', part: 'body', neg: 1, pos: 1 },
	// Breast scale: its top end (9 cm) is more than the clothes can follow.
	{ id: 'chest', label: 'Chest', part: 'body', neg: 1, pos: 0.5 },
	// Glute scale.
	{ id: 'glutes', label: 'Buttocks', part: 'body', neg: 1, pos: 1 }
];

/** The male's sliders, as scripts/cc5/male.json lists them: his chest is pectoral scale. */
const MALE_SLIDERS: readonly SliderDef[] = [
	...FACE_SLIDERS,
	{ id: 'build', label: 'Build', part: 'body', neg: 1, pos: 0.6 },
	{ id: 'muscle', label: 'Muscle', part: 'body', pos: 1 },
	{ id: 'shoulders', label: 'Shoulders', part: 'body', neg: 1, pos: 1 },
	{ id: 'hips', label: 'Hips', part: 'body', neg: 1, pos: 1 },
	{ id: 'chest', label: 'Chest', part: 'body', neg: 1, pos: 1 },
	{ id: 'glutes', label: 'Buttocks', part: 'body', neg: 1, pos: 1 }
];

export const BODIES = {
	male: { label: 'Masculine', faces: 5, sliders: MALE_SLIDERS, wear: MALE_WEAR },
	female: { label: 'Feminine', faces: 5, sliders: FEMALE_SLIDERS, wear: FEMALE_WEAR }
} as const satisfies Record<string, BodyDef>;

export type BodyId = keyof typeof BODIES;
export type WearId = keyof typeof MALE_WEAR | keyof typeof FEMALE_WEAR;

/** A body's piece, if it has one by that id. */
export function wearOf(body: BodyId, id: string): WearDef | undefined {
	const wear: Readonly<Record<string, WearDef>> = BODIES[body].wear;
	return Object.hasOwn(wear, id) ? wear[id] : undefined;
}

/** Every piece a body has, by id. */
export function wearIds(body: BodyId): WearId[] {
	return Object.keys(BODIES[body].wear) as WearId[];
}

/** A body's pieces for one slot, in order. */
export function piecesFor(body: BodyId, slot: WearSlot): WearId[] {
	return wearIds(body).filter((id) => wearOf(body, id)?.slot === slot);
}

/** The slots a body has pieces for. */
export function slotsOf(body: BodyId): WearSlot[] {
	return WEAR_SLOTS.filter((slot) => piecesFor(body, slot).length > 0);
}

/** A body's slider by id, if it has one. */
export function sliderOf(body: BodyId, id: string): SliderDef | undefined {
	const sliders: readonly SliderDef[] = BODIES[body].sliders;
	return sliders.find((s) => s.id === id);
}

/** What can be tinted: the skin, and what is worn in each slot. */
export const TINT_PARTS = ['skin', ...WEAR_SLOTS] as const;
export type TintPart = (typeof TINT_PARTS)[number];

/** The skin's colour until one is picked (the first of the old Fair...Deep swatches). */
export const DEFAULT_SKIN = '#e8c3a8';

export interface Preset {
	label: string;
	/** A CSS hex colour, `#rrggbb`. */
	color: string;
}

const CLOTH: Preset[] = [
	{ label: 'Charcoal', color: '#3a3a3c' },
	{ label: 'Bone', color: '#d8cfbd' },
	{ label: 'Oxblood', color: '#6e1f22' },
	{ label: 'Moss', color: '#4f5a35' },
	{ label: 'Ochre', color: '#a87a2c' },
	{ label: 'Slate', color: '#4b5a6b' },
	{ label: 'Umber', color: '#5a3e2b' }
];

/**
 * Colours a part offers a click away; any colour can be picked. Every part but the skin can also
 * be left as made (no tint: the texture's own colour).
 */
export const PRESETS: Record<TintPart, Preset[]> = {
	skin: [
		{ label: 'Fair', color: '#e8c3a8' },
		{ label: 'Light', color: '#d6a587' },
		{ label: 'Tan', color: '#b98262' },
		{ label: 'Olive', color: '#a07650' },
		{ label: 'Brown', color: '#7d5139' },
		{ label: 'Deep', color: '#4e3022' }
	],
	hair: [
		{ label: 'Black', color: '#1b1716' },
		{ label: 'Dark brown', color: '#3b2619' },
		{ label: 'Brown', color: '#6a4529' },
		{ label: 'Auburn', color: '#7c3519' },
		{ label: 'Blond', color: '#b89660' },
		{ label: 'Grey', color: '#8d8a86' }
	],
	shirt: CLOTH,
	pants: CLOTH,
	jacket: CLOTH,
	boots: [
		{ label: 'Black', color: '#1e1c1b' },
		{ label: 'Brown', color: '#5a3e2b' },
		{ label: 'Tan', color: '#9a7350' },
		{ label: 'Oxblood', color: '#4e1a1c' }
	]
};

const OLD_CLOTH: Readonly<Record<string, string>> = {
	charcoal: '#3a3a3c',
	bone: '#d8cfbd',
	oxblood: '#6e1f22',
	moss: '#4f5a35',
	ochre: '#a87a2c',
	slate: '#4b5a6b',
	umber: '#5a3e2b'
};

/**
 * Looks saved before any colour could be picked named a swatch of the part's palette: the colour
 * each named. `own` (as made) named none.
 */
export const OLD_SWATCHES: Readonly<Record<TintPart, Readonly<Record<string, string>>>> = {
	skin: {
		fair: '#e8c3a8',
		light: '#d6a587',
		tan: '#b98262',
		olive: '#a07650',
		brown: '#7d5139',
		deep: '#4e3022'
	},
	hair: {
		black: '#1b1716',
		'dark-brown': '#3b2619',
		brown: '#6a4529',
		auburn: '#7c3519',
		blond: '#b89660',
		grey: '#8d8a86'
	},
	shirt: OLD_CLOTH,
	pants: OLD_CLOTH,
	jacket: OLD_CLOTH,
	boots: {}
};
