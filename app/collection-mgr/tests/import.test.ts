import { describe, expect, it } from 'vitest';
import { parseCsv, parseCsvRows, toCsv } from '../src/lib/csv.ts';
import { autoMap, checkRows, importFields, mapRow, matchImages } from '../src/lib/import-fields.ts';

const fields = importFields({ length: 'mm', weight: 'g' }, [
	{ code: 'UF-0001', name: 'Era', dataType: 'text', choices: [], legacyKey: null },
	{ code: 'UF-0002', name: 'Grade', dataType: 'choice', choices: ['Good', 'Poor'], legacyKey: 'text2' },
	{ code: 'UF-0003', name: 'Exhibited', dataType: 'date', choices: [], legacyKey: null }
]);
const ctx = (mode: 'received' | 'accessioned' = 'accessioned') => ({
	mode,
	locationCodes: new Set(['STORE-A', 'HALL']),
	retiredCodes: new Set(['OLD']),
	existingAccessions: new Set(['2020.1.1'])
});

describe('csv', () => {
	it('reads quotes, commas, new lines and a byte order mark', () => {
		const rows = parseCsvRows('﻿a,b\r\n"x, y","say ""hi""\nthere"\n\n');
		expect(rows).toEqual([['a', 'b'], ['x, y', 'say "hi"\nthere']]);
		expect(parseCsv('title,location\nCup,HALL')).toEqual([{ title: 'Cup', location: 'HALL' }]);
	});
	it('writes CSV that reads back, and defuses formulas', () => {
		const text = toCsv(['a', 'b'], [['=SUM(1)', 'x,y'], [-3, null]]);
		expect(parseCsvRows(text)).toEqual([['a', 'b'], ["'=SUM(1)", 'x,y'], ['-3', '']]);
	});
});

describe('import matching and checks', () => {
	it('matches headings by key, template heading or alternative name', () => {
		const m = autoMap(['Title', 'Location Code', 'Accession No', 'Height_mm', 'Artist', 'Era', 'Whatever'], fields);
		expect(m).toEqual({ Title: 'title', 'Location Code': 'location_code', 'Accession No': 'accession_number', Height_mm: 'height', Artist: 'maker', Era: 'uf:UF-0001' });
	});

	it('matches user fields by name, by code, and by the old custom field heading they replaced', () => {
		expect(autoMap(['UF-0003', 'custom_text_2'], fields)).toEqual({ 'UF-0003': 'uf:UF-0003', custom_text_2: 'uf:UF-0002' });
	});

	it('checks user field values against their data type', () => {
		const base = { title: 'Cup', location_code: 'STORE-A', accession_number: '2026.1.1' };
		const r = checkRows([{ ...base, 'uf:UF-0002': 'good', 'uf:UF-0003': '2026-02-30' }], fields, ctx());
		expect(r.problems.map((p) => p.field)).toEqual(['Exhibited']);
		const bad = checkRows([{ ...base, 'uf:UF-0002': 'Excellent' }], fields, ctx());
		expect(bad.problems[0].message).toContain('not one of the choices');
	});

	it('passes a good row', () => {
		const row = mapRow({ t: 'Cup', l: 'store-a', a: '2026.1.1' }, { t: 'title', l: 'location_code', a: 'accession_number' });
		const r = checkRows([row], fields, ctx());
		expect(r.problems).toEqual([]);
		expect(r.unknownLocations).toEqual([]);
	});

	it('lists unknown and retired location codes so the batch can be rejected', () => {
		const r = checkRows(
			[
				{ title: 'A', location_code: 'NOPE', accession_number: '1.1.1' },
				{ title: 'B', location_code: 'old', accession_number: '1.1.2' }
			],
			fields,
			ctx()
		);
		expect(r.unknownLocations).toEqual([
			{ row: 2, code: 'NOPE', retired: false },
			{ row: 3, code: 'OLD', retired: true }
		]);
	});

	it('catches duplicate and existing accession numbers, bad dates and missing fields', () => {
		const r = checkRows(
			[
				{ title: 'A', location_code: 'HALL', accession_number: '2020.1.1' },
				{ title: 'B', location_code: 'HALL', accession_number: '2026.2.1', acquisition_date: '2026-02-30' },
				{ title: 'C', location_code: 'HALL', accession_number: '2026.2.1' },
				{ location_code: 'HALL', accession_number: '2026.2.2', visibility: 'restricted' }
			],
			fields,
			ctx()
		);
		const msgs = r.problems.map((p) => `${p.row}:${p.field}`);
		expect(msgs).toEqual(['2:accession_number', '3:acquisition_date', '4:accession_number', '5:title', '5:restricted_reason']);
	});

	it('new arrivals need no accession number and must not have one', () => {
		expect(checkRows([{ title: 'A', location_code: 'HALL' }], fields, ctx('received')).problems).toEqual([]);
		expect(checkRows([{ title: 'A', location_code: 'HALL', accession_number: '9.9.9' }], fields, ctx('received')).problems).toHaveLength(1);
	});
});

describe('matchImages', () => {
	const zip = ['photos/2026.1.3.jpg', 'photos/2026.1.3-2.JPG', '2026.1.30.jpg', 'teapot.png', 'notes.txt', '__MACOSX/photos/._2026.1.3.jpg', 'extra.jpg'];
	it('uses listed file names first, ignoring folders and case', () => {
		const { byRow, problems } = matchImages([{ images: 'Teapot.PNG; missing.jpg' }], zip);
		expect(byRow.get(0)).toEqual(['teapot.png']);
		expect(problems).toEqual([{ row: 2, field: 'images', message: 'missing.jpg is not in the images zip.' }]);
	});
	it('falls back to files named after the accession number, exact name first', () => {
		const { byRow } = matchImages([{ accession_number: '2026.1.3' }, { accession_number: '2026.1.30' }], zip);
		expect(byRow.get(0)).toEqual(['photos/2026.1.3.jpg', 'photos/2026.1.3-2.JPG']);
		expect(byRow.get(1)).toEqual(['2026.1.30.jpg']);
	});
	it('reports images nobody used and skips non images', () => {
		const { unused, imageCount } = matchImages([{ accession_number: '2026.1.3' }], zip);
		expect(imageCount).toBe(5);
		expect(unused.sort()).toEqual(['2026.1.30.jpg', 'extra.jpg', 'teapot.png']);
	});
});
