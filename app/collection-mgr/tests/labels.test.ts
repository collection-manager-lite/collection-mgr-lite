import { describe, expect, it } from 'vitest';
import { settingDefaults } from '../../packages/db/src/settings.ts';
import { canEncode, code128Bars, code128Svg, code128Values, CODE128_PATTERNS } from '../src/lib/barcode.ts';
import { availableSheets, checkSheet, CUSTOM_SHEET_ID, LABEL_SHEETS, perSheet, placeLabels } from '../src/lib/labels.ts';

describe('Code 128 barcodes', () => {
	it('has a valid pattern table', () => {
		expect(CODE128_PATTERNS).toHaveLength(107);
		CODE128_PATTERNS.forEach((p, i) => {
			const sum = [...p].reduce((a, c) => a + Number(c), 0);
			expect(sum, `pattern ${i}`).toBe(i === 106 ? 13 : 11);
		});
		expect(new Set(CODE128_PATTERNS).size).toBe(107);
	});

	it('packs the digits of an object number into set C', () => {
		// Start B, O B J -, switch to C, 00 00 16, check, stop
		const v = code128Values('OBJ-000016');
		expect(v.slice(0, 9)).toEqual([104, 47, 34, 42, 13, 99, 0, 0, 16]);
		const sum = 104 + 47 * 1 + 34 * 2 + 42 * 3 + 13 * 4 + 99 * 5 + 0 * 6 + 0 * 7 + 16 * 8;
		expect(v[9]).toBe(sum % 103);
		expect(v[10]).toBe(106);
	});

	it('keeps short digit runs in set B and splits odd runs', () => {
		expect(code128Values('A12B').slice(0, 5)).toEqual([104, 33, 17, 18, 34]);
		// 5 digits at the end: one in B, four in C
		expect(code128Values('X12345').slice(0, 6)).toEqual([104, 56, 17, 99, 23, 45]);
		expect(code128Values('123456')[0]).toBe(105);
	});

	it('includes quiet zones and only accepts printable ASCII', () => {
		const { bars, modules } = code128Bars('OBJ-000016');
		expect(bars[0][0]).toBe(10);
		expect(modules).toBe(10 + 10 * 11 + 13 + 10);
		expect(canEncode('OBJ-000016')).toBe(true);
		expect(canEncode('')).toBe(false);
		expect(canEncode('Café')).toBe(false);
		expect(code128Svg('Café')).toBe('');
		expect(code128Svg('OBJ-1')).toContain('aria-label="Barcode OBJ-1"');
	});
});

describe('label sheets', () => {
	it('every built in sheet fits its page', () => {
		for (const s of LABEL_SHEETS) expect(checkSheet(s), s.id).toEqual([]);
	});

	it('defaults point at known sheets', () => {
		const ids = LABEL_SHEETS.map((s) => s.id);
		expect(ids).toContain(settingDefaults.labels.defaultSheet);
		for (const id of settingDefaults.labels.enabledSheets) expect(ids).toContain(id);
	});

	it('flags a custom sheet that runs off the page', () => {
		const bad = { ...settingDefaults.labels.custom, across: 4 };
		expect(checkSheet(bad).join(' ')).toMatch(/right edge/);
	});

	it('adds the custom sheet only when it is named and valid', () => {
		const base = { ...settingDefaults.labels, enabledSheets: ['L7163'] };
		expect(availableSheets(base).map((s) => s.id)).toEqual(['L7163']);
		const named = { ...base, custom: { ...base.custom, name: 'Herma 4677' } };
		expect(availableSheets(named).map((s) => s.id)).toEqual(['L7163', CUSTOM_SHEET_ID]);
		expect(availableSheets({ ...base, enabledSheets: [] }).length).toBe(1);
	});

	it('skips used labels and moves on to the next sheet', () => {
		const s = LABEL_SHEETS.find((x) => x.id === 'L7160')!;
		expect(perSheet(s)).toBe(21);
		const p = placeLabels(s, 3, 20);
		expect(p[0]).toEqual({ sheet: 0, x: s.left + 2 * s.hPitch, y: s.top + 6 * s.vPitch });
		expect(p[1]).toEqual({ sheet: 1, x: s.left, y: s.top });
		expect(p[2].sheet).toBe(1);
	});
});

describe('QR codes', () => {
	it('builds the website address for an object', async () => {
		const { objectWebUrl } = await import('../src/lib/qr.ts');
		expect(objectWebUrl('https://collection.example.org/', 'OBJ-000016')).toBe('https://collection.example.org/objects/OBJ-000016/');
		expect(objectWebUrl('https://example.org/museum', 'A B')).toBe('https://example.org/museum/objects/A%20B/');
	});
	it('draws a square code with a quiet zone', async () => {
		const { qrMatrix, qrSize, qrSvg } = await import('../src/lib/qr.ts');
		const url = 'https://collection.example.org/objects/OBJ-000016/';
		const m = qrMatrix(url);
		expect(m.length).toBe(m[0].length);
		expect((m.length - 17) % 4).toBe(0);
		expect(qrSize(url)).toBe(m.length + 8);
		expect(qrSvg(url)).toContain('<path');
		expect(qrSvg('')).toBe('');
	});
});
