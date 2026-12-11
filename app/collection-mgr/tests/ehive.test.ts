import { describe, expect, it } from 'vitest';
import { parseCsvRows } from '../src/lib/csv.ts';
import {
	convertEhiveRows,
	DEFAULT_EHIVE_OPTIONS,
	locationValues,
	onlyFillEmpty,
	parseAmount,
	parseFullDate,
	parseMeasurements,
	parseYears,
	publishedValue,
	recogniseColumn,
	rightsLabel,
	splitRepeating,
	suggestTarget,
	validTarget,
	valuationType
} from '../src/lib/ehive.ts';
import { readObjectsFile } from '../src/lib/server/import-json.ts';
import { matchEhiveImages } from '../src/lib/server/import-ehive.ts';

// A synthetic eHive Detail report (never a museum's real data). eHive does not publish its report
// headings, so the same records are written once with eHive's labels and once with its Field IDs.
const BY_LABEL = `Object record id,Object number,Name/title,Object type,Public description,Brief description,Creator (or Maker),Creator role (or Maker role),Date made,Medium and materials,Measurements,Current location,Named collection,Credit line,Significance,Subject and association keywords,Rights type,Public,Valuation,Valuation date,Valuation type,Condition keyword,Condition date,Deaccession date,Period
1001,BFM.2017.26.3,"Tin, Baking Powder",Container,A baking powder tin.,Tin with paper label,Edmonds|Unknown,Manufacturer|Printer,c. 1920,metal|"organic, processed material, paper",h 120 mm x w 80 mm x d 80 mm,Store Room A,Kitchen collection,Gift of J Smith,Shows home baking.,baking|kitchen,Creative Commons - Attribution - Non-commercial (CC-BY-NC),Yes,$1250.00|300,2019-05-01|2010-01-01,Insurance|Market,Good,12/03/2024,,Early 20th century
1002,BFM.2017.26.4,,Photograph,,,,,1920s,,12 x 8 cm,,,,,,All Rights Reserved,No,,,,,,2001-01-01,
1003,BFM.2018.1.1,Kettle,,,,,,someday,copper,about the size of a cat,Display Hall,,,,,,,,,,,,,`;

const toRows = (csv: string) => {
	const [head, ...body] = parseCsvRows(csv);
	return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
};

describe('recognising eHive columns', () => {
	it('matches a column by eHive label or Field ID, ignoring case and punctuation', () => {
		expect(recogniseColumn('Medium and materials')?.target).toBe('materials');
		expect(recogniseColumn('medium_description')?.target).toBe('materials');
		expect(recogniseColumn('NAME/TITLE')?.target).toBe('title');
		expect(recogniseColumn('name')?.target).toBe('title');
		expect(recogniseColumn('web_public_description')?.target).toBe('description');
		expect(recogniseColumn('measurement_description')?.target).toBe('measurements');
		expect(recogniseColumn('Something else')).toBeNull();
	});

	it('suggests a new user field for an unknown column with values, and skips an empty one', () => {
		expect(suggestTarget('Barcode', ['A1'])).toBe('new:text');
		expect(suggestTarget('Long story', ['x'.repeat(300)])).toBe('new:longtext');
		expect(suggestTarget('Nothing', ['', ''])).toBe('skip');
	});

	it('accepts only targets that exist', () => {
		expect(validTarget('title')).toBe(true);
		expect(validTarget('uf:UF-0001')).toBe(true);
		expect(validTarget('new:date')).toBe(true);
		expect(validTarget('new:choice')).toBe(false);
		expect(validTarget('nonsense')).toBe(false);
	});
});

describe('reading eHive free text', () => {
	it('splits repeating values on the chosen delimiter and new lines', () => {
		expect(splitRepeating('a|b\nc', 'pipe')).toEqual(['a', 'b', 'c']);
		expect(splitRepeating('a, b', 'newline')).toEqual(['a, b']);
		expect(splitRepeating('a<br/>b', 'br')).toEqual(['a', 'b']);
	});

	it('reads full dates in ISO and day first order, never a month or year alone', () => {
		expect(parseFullDate('2024-03-12')).toBe('2024-03-12');
		expect(parseFullDate('12/03/2024')).toBe('2024-03-12');
		expect(parseFullDate('12 March 1920')).toBe('1920-03-12');
		expect(parseFullDate('1920')).toBeNull();
		expect(parseFullDate('31/02/2020')).toBeNull();
	});

	it('reads years from date made text only when clear', () => {
		expect(parseYears('c. 1920')).toEqual({ from: 1920, to: 1920 });
		expect(parseYears('1920s')).toEqual({ from: 1920, to: 1929 });
		expect(parseYears('1920-35')).toEqual({ from: 1920, to: 1935 });
		expect(parseYears('1920 to 1935')).toEqual({ from: 1920, to: 1935 });
		expect(parseYears('19th century')).toEqual({ from: 1801, to: 1900 });
		expect(parseYears('1920-03-01')).toEqual({ from: 1920, to: 1920 });
		expect(parseYears('someday')).toBeNull();
		expect(parseYears('1920, 1930 and 1940')).toBeNull();
	});

	it("reads eHive's measurement patterns into millimetres and grams", () => {
		expect(parseMeasurements('h 295 mm x w 22 mm')).toEqual({ heightMm: 295, widthMm: 22 });
		expect(parseMeasurements('h 13 mm x w 35 mm x d 10 mm')).toEqual({ heightMm: 13, widthMm: 35, depthMm: 10 });
		expect(parseMeasurements('h 56 mm x l 160 mm x w 14 mm')).toEqual({ heightMm: 56, widthMm: 160, depthMm: 14 });
		expect(parseMeasurements('12 x 8 cm')).toEqual({ heightMm: 120, widthMm: 80 });
		expect(parseMeasurements('2.5 kg')).toEqual({ weightG: 2500 });
		expect(parseMeasurements('12 x 8')).toBeNull();
		expect(parseMeasurements('about the size of a cat')).toBeNull();
	});

	it('reads amounts, valuation types and published flags', () => {
		expect(parseAmount('$1,250.00')).toBe(1250);
		expect(parseAmount('NZD 300')).toBe(300);
		expect(parseAmount('lots')).toBeNull();
		expect(valuationType('Insurance')).toBe('insurance');
		expect(valuationType('Appraisal')).toBe('market');
		expect(valuationType('Conservation')).toBe('other');
		expect(publishedValue('Yes')).toBe('public');
		expect(publishedValue('Draft')).toBe('private');
		expect(publishedValue('maybe')).toBeNull();
	});

	it("maps eHive's eleven rights types to the seeded rights statements", () => {
		expect(rightsLabel('Public domain (PD)')).toBe('Public Domain Mark');
		expect(rightsLabel('No rights reserved (CC0)')).toBe('No rights reserved (CC0)');
		expect(rightsLabel('Copyright status unknown (Unknown)')).toBe('Copyright undetermined');
		expect(rightsLabel('Orphaned work (Orphaned)')).toBe('Copyright undetermined');
		expect(rightsLabel('Creative Commons – Attribution (CC-BY)')).toBe('Creative Commons Attribution 4.0');
		expect(rightsLabel('Creative Commons – Attribution – Share Alike (CC-BY-SA)')).toBe('Creative Commons Attribution-ShareAlike 4.0');
		expect(rightsLabel('CC-BY-ND')).toBe('Creative Commons Attribution-NoDerivatives 4.0');
		expect(rightsLabel('Creative Commons - Attribution - Non-commercial (CC-BY-NC)')).toBe('Creative Commons Attribution-NonCommercial 4.0');
		expect(rightsLabel('CC-BY-NC-SA')).toBe('Creative Commons Attribution-NonCommercial-ShareAlike 4.0');
		expect(rightsLabel('CC-BY-NC-ND')).toBe('Creative Commons Attribution-NonCommercial-NoDerivatives 4.0');
		expect(rightsLabel('All Rights Reserved')).toBe('All rights reserved');
		expect(rightsLabel('Ask the curator')).toBeNull();
	});
});

describe('converting an eHive report', () => {
	const rows = toRows(BY_LABEL);
	const columns = Object.fromEntries(Object.keys(rows[0]).map((h) => [h, suggestTarget(h, rows.map((r) => r[h]))]));
	columns['Period'] = 'uf:UF-0009';
	const locations = { 'Store Room A': 'STORE', 'Display Hall': 'HALL', '(blank)': 'INTAKE' };
	const ctx = { userFieldTypes: new Map([['UF-0009', 'text'], ['UF-0010', 'text']]), ehiveIdCode: 'UF-0010' };
	const result = convertEhiveRows(rows, columns, locations, DEFAULT_EHIVE_OPTIONS, ctx);
	const [tin, kettle] = result.rows.map((r) => r.object);

	it('leaves out deaccessioned records by default and says why', () => {
		expect(result.rows.map((r) => r.accession)).toEqual(['BFM.2017.26.3', 'BFM.2018.1.1']);
		expect(result.skipped[0].message).toMatch(/BFM.2017.26.4 is deaccessioned/);
		const all = convertEhiveRows(rows, columns, locations, { ...DEFAULT_EHIVE_OPTIONS, deaccessioned: 'include' }, ctx);
		expect(all.rows).toHaveLength(3);
		expect(all.rows[1].object.title).toBe('Photograph BFM.2017.26.4');
	});

	it('maps the core fields of a record', () => {
		expect(tin).toMatchObject({
			accessionNumber: 'BFM.2017.26.3',
			title: 'Tin, Baking Powder',
			objectType: 'Container',
			description: 'A baking powder tin.',
			maker: 'Edmonds (Manufacturer); Unknown (Printer)',
			dateMade: 'c. 1920',
			yearFrom: 1920,
			yearTo: 1920,
			materials: ['metal', 'paper'],
			tags: ['baking', 'kitchen'],
			collection: { name: 'Kitchen collection' },
			creditLine: 'Gift of J Smith',
			location: { code: 'STORE' },
			visibility: 'public',
			condition: { label: 'Good', date: '2024-03-12' },
			dimensions: { heightMm: 120, widthMm: 80, depthMm: 80, note: 'h 120 mm x w 80 mm x d 80 mm' },
			userFields: { 'UF-0009': 'Early 20th century', 'UF-0010': '1001' }
		});
		expect(tin.notes).toContain('Brief description: Tin with paper label');
		expect(result.rows[0].rights).toBe('Creative Commons Attribution-NonCommercial 4.0');
	});

	it('pairs repeating valuation values by position', () => {
		expect(tin.valuations).toEqual([
			{ amount: 1250, valuedOn: '2019-05-01', type: 'insurance' },
			{ amount: 300, valuedOn: '2010-01-01', type: 'market' }
		]);
	});

	it('writes Significance as a Private story', () => {
		expect(tin.stories).toEqual([{ title: 'Significance', markdown: 'Shows home baking.', visibility: 'private' }]);
	});

	it('keeps text it cannot read and warns about it', () => {
		expect(kettle.dimensions).toEqual({ note: 'about the size of a cat' });
		expect(kettle).not.toHaveProperty('yearFrom');
		expect(kettle.location).toEqual({ code: 'HALL' });
		expect(kettle.visibility).toBe('private');
		const kettleWarnings = result.warnings.filter((w) => w.row === 4).map((w) => w.message);
		expect(kettleWarnings.some((m) => m.includes('someday'))).toBe(true);
		expect(kettleWarnings.some((m) => m.includes('size of a cat'))).toBe(true);
	});

	it('gives the same objects from headings written as Field IDs', () => {
		const ids = BY_LABEL.split('\n');
		ids[0] = ids[0]
			.replace('Name/title', 'name')
			.replace('Public description', 'web_public_description')
			.replace('Medium and materials', 'medium_description')
			.replace('Measurements', 'measurement_description')
			.replace('Creator (or Maker)', 'primary_creator_maker')
			.replace('Creator role (or Maker role)', 'primary_creator_maker_role')
			.replace('Object number', 'object_number');
		const rows2 = toRows(ids.join('\n'));
		const cols2 = Object.fromEntries(Object.keys(rows2[0]).map((h) => [h, suggestTarget(h, rows2.map((r) => r[h]))]));
		cols2['Period'] = 'uf:UF-0009';
		expect(convertEhiveRows(rows2, cols2, locations, DEFAULT_EHIVE_OPTIONS, ctx).rows.map((r) => r.object)).toEqual(result.rows.map((r) => r.object));
	});

	it('produces records the JSON import accepts', () => {
		const file = JSON.stringify({ format: 'collection-mgr-lite.objects', version: 1, objects: result.rows.map((r) => r.object) });
		expect(readObjectsFile(file)).toHaveLength(2);
	});

	it('lists each location value with its count', () => {
		expect(locationValues(rows, 'Current location')).toEqual([
			{ value: '(blank)', count: 1 },
			{ value: 'Display Hall', count: 1 },
			{ value: 'Store Room A', count: 1 }
		]);
	});

	it('only fills empty fields when asked, keeping numbers and new stories', () => {
		const next = { number: 'OBJ-000001', title: 'New title', description: 'From eHive', dimensions: { heightMm: 10, note: 'h 10 mm' }, location: { code: 'HALL' }, stories: [{ title: 'Significance' }] };
		const current = { title: 'Old title', description: null, dimensions: { heightMm: 12, note: null }, location: { code: 'STORE' } };
		expect(onlyFillEmpty(next, current)).toEqual({ number: 'OBJ-000001', description: 'From eHive', dimensions: { note: 'h 10 mm' }, stories: [{ title: 'Significance' }] });
	});
});

describe('matching an images zip to eHive objects', () => {
	it('matches by accession number or eHive record id, exact names first, and lists the rest', () => {
		const targets = [
			{ id: 1, accession: 'BFM.2017.26.3', ehiveId: '1001' },
			{ id: 2, accession: 'BFM.2017.26.30', ehiveId: '1002' }
		];
		const { byObject, unmatched } = matchEhiveImages(targets, ['photos/BFM.2017.26.3-2.jpg', 'photos/BFM.2017.26.3.jpg', 'BFM.2017.26.30.JPG', '1002_back.png', 'other.jpg', 'notes.txt', '__MACOSX/x.jpg']);
		expect(byObject.get(1)).toEqual(['photos/BFM.2017.26.3.jpg', 'photos/BFM.2017.26.3-2.jpg']);
		expect(byObject.get(2)).toEqual(['BFM.2017.26.30.JPG', '1002_back.png']);
		expect(unmatched).toEqual(['other.jpg']);
	});
});
