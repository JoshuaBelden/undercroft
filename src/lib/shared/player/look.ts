import {
	BODIES,
	DEFAULT_SKIN,
	OLD_SWATCHES,
	DRESSED_SLOTS,
	piecesFor,
	sliderOf,
	slotsOf,
	TINT_PARTS,
	wearOf,
	type BodyId,
	type SliderDef,
	type TintPart,
	type WearId,
	type WearSlot
} from '../../content/player/wardrobe.ts';

/**
 * How a player's explorer looks: the body, its face, where each of its sliders is, what is worn
 * in each slot, and the colour of each tintable part. Saved on the explorer, sent with the player
 * so everyone draws them the same. See docs/dev/player.md#the-look.
 */
export interface Look {
	body: BodyId;
	/** 0 is the body's own face; n is its shape key `face-<n>`. */
	face: number;
	/**
	 * Each slider moved off the middle, by id: -1..1 (0..1 for one with no `neg` end), in steps of
	 * SLIDER_STEP. A slider not here is at 0.
	 */
	shape: Partial<Record<string, number>>;
	wear: Partial<Record<WearSlot, WearId>>;
	/** Each part's colour, `#rrggbb`. A part not here is as made (the skin: DEFAULT_SKIN). */
	tints: Partial<Record<TintPart, string>>;
}

/** The sliders' resolution: a value is a whole number of these. */
export const SLIDER_STEP = 0.05;
/** Steps in one unit (by which a value is divided, so 0.15 comes out as 0.15). */
const STEPS = Math.round(1 / SLIDER_STEP);

export const DEFAULT_LOOK: Look = {
	body: 'male',
	face: 0,
	shape: {},
	wear: { hair: 'hair-short', shirt: 'shirt-sweater', pants: 'pants-jeans', boots: 'boots-biker' },
	tints: { skin: '#d6a587' }
};

/** What a body wears until it is dressed otherwise: the first piece of each of DRESSED_SLOTS. */
export function defaultWear(body: BodyId): Look['wear'] {
	const wear: Look['wear'] = {};
	for (const slot of slotsOf(body)) {
		if (DRESSED_SLOTS.has(slot)) wear[slot] = piecesFor(body, slot)[0];
	}
	return wear;
}

/** Whether a look's shirt is a dress, which takes the pants slot too. */
export function inDress(body: BodyId, wear: Look['wear']): boolean {
	return wear.shirt !== undefined && wearOf(body, wear.shirt)?.dress === true;
}

/**
 * `wear` with `slot` changed to `id` (null: nothing). A dress takes the pants off, and pants
 * take a dress off: a dress is worn in the shirt slot and fills the pants slot too.
 */
export function wearing(
	body: BodyId,
	wear: Look['wear'],
	slot: WearSlot,
	id: WearId | null
): Look['wear'] {
	const next: Look['wear'] = { ...wear };
	if (id === null) delete next[slot];
	else next[slot] = id;
	if (slot === 'shirt' && inDress(body, next)) delete next.pants;
	if (slot === 'pants' && id !== null && inDress(body, wear)) delete next.shirt;
	return next;
}

/** The lowest a slider goes: -1, or 0 for one with no `neg` end. */
export function sliderMin(slider: SliderDef): number {
	return slider.neg === undefined ? 0 : -1;
}

const HEX = /^#[0-9a-f]{6}$/;

/** A colour from anything: `#rrggbb` (lower case), or null. `#RGB` and upper case are taken too. */
export function cleanColor(raw: unknown): string | null {
	if (typeof raw !== 'string') return null;
	let hex = raw.trim().toLowerCase();
	if (/^#[0-9a-f]{3}$/.test(hex)) hex = '#' + [...hex.slice(1)].map((c) => c + c).join('');
	return HEX.test(hex) ? hex : null;
}

/**
 * A look from anything (a request, a saved document, a snapshot): nothing at all is the default
 * look; within one, an unknown body or face falls back to the default, a slot left out is empty,
 * and a look naming a piece the body lacks (or in the wrong slot) is dressed in `defaultWear`. Sliders
 * the body lacks are dropped, the rest kept in range on a step. A colour is `#rrggbb`; a swatch
 * id saved before colours could be picked becomes its colour.
 */
export function cleanLook(raw: unknown): Look {
	if (!raw || typeof raw !== 'object') return structuredClone(DEFAULT_LOOK);
	const r = raw as Record<string, unknown>;
	const body =
		typeof r.body === 'string' && Object.hasOwn(BODIES, r.body)
			? (r.body as BodyId)
			: DEFAULT_LOOK.body;
	const faces = BODIES[body].faces;
	const face =
		typeof r.face === 'number' && Number.isInteger(r.face) && r.face >= 0 && r.face < faces
			? r.face
			: 0;

	const rawShape = record(r.shape);
	const shape: Look['shape'] = {};
	for (const [id, value] of Object.entries(rawShape)) {
		const slider = sliderOf(body, id);
		if (!slider || typeof value !== 'number' || !Number.isFinite(value)) continue;
		const kept = stepped(Math.min(1, Math.max(sliderMin(slider), value)));
		if (kept !== 0) shape[id] = kept;
	}

	// A slot left out is empty. A look naming pieces the body lacks is from before its wardrobe
	// changed (either body's MakeHuman pieces): it gets the body's own clothes.
	const rawWear = r.wear && typeof r.wear === 'object' ? record(r.wear) : null;
	const known = (slot: WearSlot, id: unknown): id is WearId =>
		typeof id === 'string' && wearOf(body, id)?.slot === slot;
	const stale =
		!rawWear ||
		Object.entries(rawWear).some(([slot, id]) => id != null && !known(slot as WearSlot, id));
	const wear: Look['wear'] = stale ? defaultWear(body) : {};
	if (!stale) {
		for (const slot of slotsOf(body)) {
			const id = rawWear[slot];
			if (known(slot, id)) wear[slot] = id;
		}
		// A dress fills the pants slot: anything there is dropped.
		if (inDress(body, wear)) delete wear.pants;
	}

	const rawTints = record(r.tints);
	const tints: Look['tints'] = {};
	for (const part of TINT_PARTS) {
		const value = rawTints[part];
		const old = typeof value === 'string' ? OLD_SWATCHES[part][value] : undefined;
		const color = old ?? cleanColor(value);
		if (color) tints[part] = color;
	}
	return { body, face, shape, wear, tints };
}

function record(value: unknown): Record<string, unknown> {
	return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

/** A slider's value on its step, never -0. */
function stepped(value: number): number {
	const steps = Math.round(value * STEPS);
	return steps === 0 ? 0 : steps / STEPS;
}

/**
 * A look picked at random (`random` gives 0..1): any body, face, slider positions and pieces,
 * and any colours. For the admin panel's Random look.
 */
export function randomLook(random: () => number): Look {
	const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length) % list.length];
	const body = pick(Object.keys(BODIES) as BodyId[]);
	const shape: Look['shape'] = {};
	for (const slider of BODIES[body].sliders as readonly SliderDef[]) {
		const min = sliderMin(slider);
		// The middle half of its range: the ends are for players who want them.
		const value = stepped(min + (1 - min) * (0.25 + 0.5 * random()));
		if (value !== 0) shape[slider.id] = value;
	}
	const wear: Look['wear'] = {};
	for (const slot of slotsOf(body)) {
		const pieces = piecesFor(body, slot);
		// Mostly dressed as a body usually is: an outer layer half the time, the rest now and then bare.
		const bare = DRESSED_SLOTS.has(slot) ? random() < 0.1 : random() < 0.5;
		const choice = bare ? null : pick(pieces);
		if (choice && !(slot === 'pants' && inDress(body, wear))) wear[slot] = choice;
	}
	const tints: Look['tints'] = {};
	for (const part of TINT_PARTS) {
		// Now and then a part as made (the skin always has a colour).
		if (part !== 'skin' && random() < 0.25) continue;
		tints[part] =
			'#' +
			[0, 1, 2]
				.map(() =>
					Math.floor(random() * 256)
						.toString(16)
						.padStart(2, '0')
				)
				.join('');
	}
	return {
		body,
		face: Math.floor(random() * BODIES[body].faces) % BODIES[body].faces,
		shape,
		wear,
		tints
	};
}

/** The colour a part is tinted with: its chosen one, the skin's default, or null (as made). */
export function tintOf(look: Look, part: TintPart): string | null {
	return look.tints[part] ?? (part === 'skin' ? DEFAULT_SKIN : null);
}

/**
 * The shape keys a look sets, by name: its face's, and each slider's end it leans to, as far as
 * it leans times how far that end goes (`SliderDef`'s `neg`, `pos`). Any other is 0.
 */
export function shapeWeights(look: Look): Map<string, number> {
	const weights = new Map<string, number>();
	if (look.face > 0) weights.set(`face-${look.face}`, 1);
	for (const slider of BODIES[look.body].sliders as readonly SliderDef[]) {
		const value = look.shape[slider.id] ?? 0;
		if (value < 0 && slider.neg) weights.set(`${slider.id}-neg`, -value * slider.neg);
		if (value > 0 && slider.pos) weights.set(`${slider.id}-pos`, value * slider.pos);
	}
	return weights;
}
