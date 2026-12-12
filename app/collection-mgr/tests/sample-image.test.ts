/**
 * Drawn sample pictures (src/lib/sample-image.ts), used by cml-seed-images.
 */
import { describe, expect, it } from 'vitest';
import { sampleImageSvg, sampleKind, themeHue, wrapTitle } from '../src/lib/sample-image.ts';

describe('sampleKind', () => {
	it.each([
		['lobby', 'poster'],
		['vehicle toy', 'vehicle'],
		['Clothing and textile', 'costume'],
		['Sound or video recording', 'record'],
		['something new', 'object'],
		[null, 'object']
	])('%s draws a %s', (tag, kind) => expect(sampleKind(tag)).toBe(kind));
});

describe('themeHue', () => {
	it('keeps the same colour for the same theme, whatever the case', () => {
		expect(themeHue('Star Trek')).toBe(themeHue('star trek'));
		expect(themeHue('Star Trek')).toBeGreaterThanOrEqual(0);
		expect(themeHue('Star Trek')).toBeLessThan(360);
	});
});

describe('wrapTitle', () => {
	it('keeps short titles on one line', () => expect(wrapTitle('Mug, EVA pod')).toEqual(['Mug, EVA pod']));
	it('cuts long titles to the line limit with an ellipsis', () => {
		const lines = wrapTitle('word '.repeat(60), 20, 3);
		expect(lines).toHaveLength(3);
		expect(lines[2].endsWith('...')).toBe(true);
	});
});

describe('sampleImageSvg', () => {
	it('escapes the title and theme so they cannot break the picture', () => {
		const svg = sampleImageSvg({ title: 'Towel <"Don\'t Panic"> & more', theme: 'A&B', kind: 'object' });
		expect(svg).not.toContain('<"');
		expect(svg).toContain('&#38;');
		expect(svg.startsWith('<svg')).toBe(true);
	});
});
