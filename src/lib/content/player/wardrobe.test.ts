import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MODELS } from '../models.generated.ts';
import { bodyPaths, wearPath } from './model.ts';
import {
	BODIES,
	BOOTS_HIDE_BIT,
	OLD_SWATCHES,
	OPTIONAL_SLOTS,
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

interface FemaleJson {
	faces: { id: string }[];
	sliders: { id: string; label: string; part: string; neg?: string; pos?: string }[];
	wear: { id: string; slot: string; label: string }[];
}

const female = JSON.parse(readFileSync('scripts/cc5/female.json', 'utf8')) as FemaleJson;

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

	it('gives each of a body’s pieces its own hide bit, clear of the boots’, within a float’s exact range', () => {
		for (const body of bodies) {
			const bits = wearIds(body).flatMap((id) => wearOf(body, id)?.hideBit ?? []);
			expect(new Set(bits).size).toBe(bits.length);
			expect(bits).not.toContain(BOOTS_HIDE_BIT);
			for (const bit of bits) expect(bit).toBeLessThan(24);
		}
	});

	it('has pieces for hair, shirts and pants on every body', () => {
		for (const body of bodies) {
			for (const slot of ['hair', 'shirt', 'pants'] as const) {
				expect(piecesFor(body, slot).length, `${body} ${slot}`).toBeGreaterThan(0);
				expect(OPTIONAL_SLOTS.has(slot)).toBe(false);
			}
		}
		expect(slotsOf('female')).toContain('boots');
		expect(slotsOf('male')).not.toContain('boots');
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

describe('the female wardrobe and scripts/cc5/female.json', () => {
	it('lists the same pieces, in the same order, slots and labels', () => {
		expect(wearIds('female')).toEqual(female.wear.map((w) => w.id));
		for (const w of female.wear) {
			expect(wearOf('female', w.id)).toMatchObject({ slot: w.slot, label: w.label });
		}
	});

	it('gives the pieces the hide bits wardrobe_cc5.py marks: garments from 1 in order, hair none', () => {
		const garments = female.wear.filter((w) => w.slot !== 'hair');
		garments.forEach((w, i) => expect(wearOf('female', w.id)?.hideBit, w.id).toBe(i + 1));
		for (const w of female.wear.filter((w) => w.slot === 'hair'))
			expect(wearOf('female', w.id)?.hideBit).toBeUndefined();
	});

	it('has its faces (and her own) and its sliders, with the same ends', () => {
		expect(BODIES.female.faces).toBe(female.faces.length + 1);
		const sliders = BODIES.female.sliders as readonly SliderDef[];
		expect(sliders.map((s) => s.id)).toEqual(female.sliders.map((s) => s.id));
		for (const [i, s] of female.sliders.entries()) {
			expect(sliders[i]).toMatchObject({ label: s.label, part: s.part });
			expect(sliders[i].neg !== undefined).toBe(s.neg !== undefined);
			expect(sliders[i].pos !== undefined).toBe(s.pos !== undefined);
		}
	});
});
