import { describe, expect, it } from 'vitest';
import { describeSize, displayToMm, mmToDisplay } from '../src/lib/units.ts';
import { formatDay } from '../src/lib/format.ts';

describe('units and dates', () => {
	it('converts between millimetres and inches', () => {
		expect(mmToDisplay(254, 'imperial')).toBe(10);
		expect(displayToMm(10, 'imperial')).toBe(254);
		expect(mmToDisplay(254, 'metric')).toBe(254);
	});
	it('describes a size', () => {
		expect(describeSize({ heightMm: 300, widthMm: 200, depthMm: null, weightG: 1200 }, 'metric')).toBe('300 x 200 mm, 1200 g');
	});
	it('formats date only values without shifting the day', () => {
		expect(formatDay('2026-12-03', 'DD/MM/YYYY')).toBe('03/12/2026');
		expect(formatDay('2026-12-03', 'D MMM YYYY')).toBe('3 Dec 2026');
	});
});
