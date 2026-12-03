import { describe, expect, it } from 'vitest';
import {
	cleanColor,
	cleanLook,
	DEFAULT_LOOK,
	defaultWear,
	inDress,
	randomLook,
	shapeWeights,
	tintOf,
	wearing
} from './look.ts';

describe('cleanLook', () => {
	it('keeps a valid look as it is', () => {
		const look = {
			body: 'female',
			face: 3,
			shape: { jaw: -0.4, muscle: 0.75 },
			wear: {
				hair: 'hair-braid',
				shirt: 'shirt-tee',
				pants: 'pants-jeans',
				jacket: 'jacket-coat',
				boots: 'boots-work'
			},
			tints: { skin: '#4e3022', hair: '#7c3519', pants: '#4f5a35' }
		};
		expect(cleanLook(look)).toEqual(look);
	});

	it('gives the default look for nothing, or for something that is not a look', () => {
		expect(cleanLook(undefined)).toEqual(DEFAULT_LOOK);
		expect(cleanLook('female')).toEqual(DEFAULT_LOOK);
		expect(cleanLook({})).toEqual({ ...DEFAULT_LOOK, tints: {} });
	});

	it('falls back on an unknown body or a face the body lacks', () => {
		expect(cleanLook({ body: 'ogre' }).body).toBe(DEFAULT_LOOK.body);
		expect(cleanLook({ body: 'toString' }).body).toBe(DEFAULT_LOOK.body);
		expect(cleanLook({ body: 'male', face: 5 }).face).toBe(0);
		expect(cleanLook({ body: 'male', face: 1.5 }).face).toBe(0);
		expect(cleanLook({ body: 'male', face: -1 }).face).toBe(0);
	});

	it('dresses a look naming a piece the body lacks, or one in the wrong slot, as the body is', () => {
		expect(
			cleanLook({ body: 'male', wear: { hair: 'pants-wool', pants: 'pants-wool' } }).wear
		).toEqual(DEFAULT_LOOK.wear);
		expect(
			cleanLook({ body: 'male', wear: { shirt: 'shirt-tee', pants: 'pants-wool' } }).wear
		).toEqual(DEFAULT_LOOK.wear);
	});

	it('leaves any slot left out empty: none of anything is a choice', () => {
		expect(cleanLook({ body: 'female', wear: {} }).wear).toEqual({});
		expect(cleanLook({ body: 'female', wear: { pants: 'pants-work' } }).wear).toEqual({
			pants: 'pants-work'
		});
		expect(cleanLook({ body: 'male', wear: { hair: null } }).wear).toEqual({});
	});

	it('dresses a look with no clothes at all given in the body’s own', () => {
		expect(cleanLook({ body: 'female' }).wear).toEqual(defaultWear('female'));
	});

	it('dresses a female look saved in the MakeHuman pieces in her own', () => {
		const look = cleanLook({
			body: 'female',
			wear: { hair: 'hair-afro', shirt: 'shirt', pants: 'pants-cargo', jacket: 'jacket-sweater' }
		});
		expect(look.wear).toEqual(defaultWear('female'));
		expect(look.wear.boots).toBe('boots-laced');
		expect(look.wear.jacket).toBeUndefined();
	});

	it('keeps a piece by name only on a body that has one by that name', () => {
		expect(cleanLook({ body: 'female', wear: { hair: 'hair-bob' } }).wear.hair).toBe('hair-bob');
		expect(cleanLook({ body: 'male', wear: { hair: 'hair-curtains' } }).wear.hair).toBe(
			'hair-curtains'
		);
		expect(cleanLook({ body: 'male', wear: { hair: 'hair-bob' } }).wear).toEqual(
			defaultWear('male')
		);
	});

	it('dresses a male look saved in the MakeHuman pieces in his own', () => {
		const look = cleanLook({
			body: 'male',
			wear: { hair: 'hair-afro', shirt: 'shirt', pants: 'pants-cargo', jacket: 'jacket-sweater' }
		});
		expect(look.wear).toEqual(defaultWear('male'));
		expect(look.wear.boots).toBe('boots-biker');
	});

	it('takes the pants off a look in a dress', () => {
		const look = cleanLook({
			body: 'female',
			wear: { shirt: 'dress-halter', pants: 'pants-jeans', boots: 'boots-laced' }
		});
		expect(look.wear).toEqual({ shirt: 'dress-halter', boots: 'boots-laced' });
	});

	it('leaves an optional slot empty', () => {
		expect(cleanLook({ wear: { jacket: 'nope' } }).wear.jacket).toBeUndefined();
	});

	it('keeps sliders in range and on a step, and drops those the body lacks', () => {
		const look = cleanLook({
			body: 'female',
			shape: { jaw: -3, chin: 0.333, muscle: -0.5, lips: 0.01, horns: 1, hips: 'wide', nose: NaN }
		});
		expect(cleanLook({ body: 'female', shape: { chest: 2 } }).shape).toEqual({ chest: 1 });
		expect(look.shape).toEqual({ jaw: -1, chin: 0.35 });
		expect(cleanLook({ body: 'male', shape: { jaw: 0.5, horns: 1 } }).shape).toEqual({ jaw: 0.5 });
	});

	it('keeps colours as #rrggbb, turns old swatch ids into theirs, and drops anything else', () => {
		const look = cleanLook({
			tints: {
				skin: 'deep',
				hair: 'brown',
				shirt: '#ABC',
				pants: '#12345g',
				jacket: 'own',
				boots: '#102030',
				ears: '#ffffff'
			}
		});
		expect(look.tints).toEqual({
			skin: '#4e3022',
			hair: '#6a4529',
			shirt: '#aabbcc',
			boots: '#102030'
		});
	});
});

describe('wearing', () => {
	const worn = { shirt: 'shirt-tee', pants: 'pants-jeans', boots: 'boots-laced' } as const;

	it('puts a piece on in its slot, or takes it off', () => {
		expect(wearing('female', worn, 'jacket', 'jacket-coat')).toEqual({
			...worn,
			jacket: 'jacket-coat'
		});
		expect(wearing('female', worn, 'shirt', null)).toEqual({
			pants: 'pants-jeans',
			boots: 'boots-laced'
		});
	});

	it('takes the pants off for a dress, and the dress off for pants', () => {
		const dressed = wearing('female', worn, 'shirt', 'dress-plain');
		expect(dressed).toEqual({ shirt: 'dress-plain', boots: 'boots-laced' });
		expect(inDress('female', dressed)).toBe(true);
		expect(wearing('female', dressed, 'pants', 'pants-skirt')).toEqual({
			pants: 'pants-skirt',
			boots: 'boots-laced'
		});
		expect(wearing('female', dressed, 'pants', null)).toEqual(dressed);
		expect(wearing('female', dressed, 'shirt', 'shirt-tee')).toEqual({
			shirt: 'shirt-tee',
			boots: 'boots-laced'
		});
	});
});

describe('cleanColor', () => {
	it('takes #rrggbb and #rgb in any case, and nothing else', () => {
		expect(cleanColor('#A0b1C2')).toBe('#a0b1c2');
		expect(cleanColor(' #fff ')).toBe('#ffffff');
		expect(cleanColor('fff')).toBeNull();
		expect(cleanColor('#ffff')).toBeNull();
		expect(cleanColor(12)).toBeNull();
	});
});

describe('tintOf', () => {
	it('is the chosen colour, the skin’s default, or as made', () => {
		expect(tintOf(cleanLook({ tints: { hair: '#1b1716' } }), 'hair')).toBe('#1b1716');
		expect(tintOf(DEFAULT_LOOK, 'hair')).toBeNull();
		expect(tintOf(cleanLook({}), 'skin')).toBe('#e8c3a8');
	});
});

describe('shapeWeights', () => {
	it('sets the face’s key, and each slider’s end as far as it leans, scaled by how far it goes', () => {
		const weights = shapeWeights(
			cleanLook({ body: 'female', face: 2, shape: { jaw: -0.5, build: 1, muscle: 0.25 } })
		);
		expect(Object.fromEntries(weights)).toEqual({
			'face-2': 1,
			'jaw-neg': 0.5,
			'build-pos': 0.6,
			'muscle-pos': 0.25
		});
	});

	it('sets nothing for the body as made', () => {
		expect(shapeWeights(DEFAULT_LOOK).size).toBe(0);
	});
});

describe('randomLook', () => {
	it('is always a look cleanLook keeps as it is', () => {
		let seed = 1;
		const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
		for (let i = 0; i < 100; i++) {
			const look = randomLook(random);
			expect(cleanLook(look)).toEqual(look);
		}
	});
});
