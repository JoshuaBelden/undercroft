import { describe, expect, it } from 'vitest';
import { hexToHsv, hsvToHex } from './hsv.ts';

describe('hsv', () => {
	it('reads the primaries, black, white and grey', () => {
		expect(hexToHsv('#ff0000')).toEqual({ h: 0, s: 1, v: 1 });
		expect(hexToHsv('#00ff00')).toEqual({ h: 120, s: 1, v: 1 });
		expect(hexToHsv('#0000ff')).toEqual({ h: 240, s: 1, v: 1 });
		expect(hexToHsv('#000000')).toEqual({ h: 0, s: 0, v: 0 });
		expect(hexToHsv('#ffffff')).toEqual({ h: 0, s: 0, v: 1 });
		expect(hexToHsv('#808080').s).toBe(0);
	});

	it('gives back every colour it reads', () => {
		for (const hex of ['#e8c3a8', '#1b1716', '#6e1f22', '#4b5a6b', '#ff00ff', '#123456', '#fedcba'])
			expect(hsvToHex(hexToHsv(hex))).toBe(hex);
	});

	it('writes a hue all the way round', () => {
		expect(hsvToHex({ h: 60, s: 1, v: 1 })).toBe('#ffff00');
		expect(hsvToHex({ h: 300, s: 1, v: 1 })).toBe('#ff00ff');
		expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#ff0000');
		expect(hsvToHex({ h: 200, s: 0, v: 0.5 })).toBe('#808080');
	});
});
