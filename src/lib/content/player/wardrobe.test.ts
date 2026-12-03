import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODELS } from '../models.generated.ts';
import { bodyPaths, wearPath } from './model.ts';
import {
	BODIES,
	OLD_SWATCHES,
	DRESSED_SLOTS,
	piecesFor,
	PRESETS,
	slotsOf,
	TINT_PARTS,
	wearIds,
	wearOf,
	type BodyId,
	type SliderDef
} from './wardrobe.ts';

const bodies = Object.keys(BODIES) as BodyId[];

interface BodyJson {
	faces: { id: string }[];
	sliders: { id: string; label: string; part: string; neg?: string; pos?: string }[];
	wear: { id: string; slot: string; label: string; dress?: boolean }[];
}

const json = (body: BodyId) =>
	JSON.parse(readFileSync(`scripts/cc5/${body}.json`, 'utf8')) as BodyJson;

describe('the wardrobe', () => {
	it('has every body’s mesh, clips and pieces built', () => {
		for (const body of bodies) {
			const paths = bodyPaths(body);
			expect(MODELS, paths.body).toHaveProperty([paths.body]);
			expect(MODELS, paths.anims).toHaveProperty([paths.anims]);
			for (const id of wearIds(body))
				expect(MODELS, wearPath(body, id)).toHaveProperty([wearPath(body, id)]);
		}
	});

	it('gives each of a body’s pieces its own hide bit, from 1, within a float’s exact range', () => {
		for (const body of bodies) {
			const bits = wearIds(body).flatMap((id) => wearOf(body, id)?.hideBit ?? []);
			expect(new Set(bits).size).toBe(bits.length);
			for (const bit of bits) expect(bit).toBeGreaterThan(0);
			for (const bit of bits) expect(bit).toBeLessThan(24);
		}
	});

	it('has pieces for every slot on every body, and a shirt that isn’t a dress first', () => {
		for (const body of bodies) {
			expect(slotsOf(body)).toEqual(['hair', 'shirt', 'pants', 'jacket', 'boots']);
			for (const slot of ['hair', 'shirt', 'pants', 'boots'] as const) {
				expect(DRESSED_SLOTS.has(slot)).toBe(true);
			}
			expect(wearOf(body, piecesFor(body, 'shirt')[0])?.dress).toBeUndefined();
		}
	});

	it('has dresses only in the shirt slot', () => {
		for (const body of bodies) {
			for (const id of wearIds(body)) {
				if (wearOf(body, id)?.dress) expect(wearOf(body, id)?.slot).toBe('shirt');
			}
		}
	});

	it('gives each slider an end, each end a shape key’s share of 0..1, and no two the same id', () => {
		for (const body of bodies) {
			const sliders = BODIES[body].sliders as readonly SliderDef[];
			expect(new Set(sliders.map((s) => s.id)).size).toBe(sliders.length);
			for (const s of sliders) {
				expect(s.neg !== undefined || s.pos !== undefined).toBe(true);
				for (const end of [s.neg, s.pos]) {
					if (end !== undefined) expect(end).toBeGreaterThan(0);
					if (end !== undefined) expect(end).toBeLessThanOrEqual(1);
				}
			}
		}
	});

	it('has valid preset colours, and old swatches as colours', () => {
		for (const part of TINT_PARTS) {
			for (const p of PRESETS[part]) expect(p.color).toMatch(/^#[0-9a-f]{6}$/);
			for (const c of Object.values(OLD_SWATCHES[part])) expect(c).toMatch(/^#[0-9a-f]{6}$/);
		}
	});
});

describe.each(bodies)('the %s wardrobe and scripts/cc5/<body>.json', (body) => {
	const data = json(body);

	it('lists the same pieces, in the same order, slots, labels and dresses', () => {
		expect(wearIds(body)).toEqual(data.wear.map((w) => w.id));
		for (const w of data.wear) {
			expect(wearOf(body, w.id)).toMatchObject({ slot: w.slot, label: w.label });
			expect(wearOf(body, w.id)?.dress).toBe(w.dress);
		}
	});

	it('gives the pieces the hide bits wardrobe_cc5.py marks: garments from 1 in order, hair none', () => {
		const garments = data.wear.filter((w) => w.slot !== 'hair');
		garments.forEach((w, i) => expect(wearOf(body, w.id)?.hideBit, w.id).toBe(i + 1));
		for (const w of data.wear.filter((w) => w.slot === 'hair'))
			expect(wearOf(body, w.id)?.hideBit).toBeUndefined();
	});

	it('has its faces (and its own) and its sliders, with the same ends', () => {
		expect(BODIES[body].faces).toBe(data.faces.length + 1);
		const sliders = BODIES[body].sliders as readonly SliderDef[];
		expect(sliders.map((s) => s.id)).toEqual(data.sliders.map((s) => s.id));
		for (const [i, s] of data.sliders.entries()) {
			expect(sliders[i]).toMatchObject({ label: s.label, part: s.part });
			expect(sliders[i].neg !== undefined).toBe(s.neg !== undefined);
			expect(sliders[i].pos !== undefined).toBe(s.pos !== undefined);
		}
	});
});
