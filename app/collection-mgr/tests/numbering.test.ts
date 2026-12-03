import { describe, expect, it } from 'vitest';
import {
	accessionSortKey,
	formatSequenceNumber,
	nextAcquisitionNumber,
	nextItemNumber,
	normaliseLocationCode,
	parseAccession,
	partLetter,
	suggestLocationCode,
	validAccessionNumber,
	validLocationCode
} from '../src/lib/numbering.ts';

describe('numbering', () => {
	it('formats object numbers with prefix and padding', () => {
		expect(formatSequenceNumber('OBJ-', 6, 123)).toBe('OBJ-000123');
		expect(formatSequenceNumber('', 3, 12345)).toBe('12345');
	});

	it('sorts accession numbers naturally', () => {
		const list = ['2026.3.10', '2026.3.9', '2026.10.1', '2025.1.1', '2026.3.9a'];
		const sorted = [...list].sort((a, b) => accessionSortKey(a).localeCompare(accessionSortKey(b)));
		expect(sorted).toEqual(['2025.1.1', '2026.3.9', '2026.3.9a', '2026.3.10', '2026.10.1']);
	});

	it('parses Year.Acquisition.Item and ignores legacy formats', () => {
		expect(parseAccession('2026.3.1b')).toEqual({ year: 2026, acquisition: 3, item: 1, part: 'b' });
		expect(parseAccession('A-1987-12')).toBeNull();
	});

	it('suggests the next acquisition and item numbers', () => {
		const used = ['2026.1.1', '2026.3.1', '2026.3.2', '2026.3.2a', '2025.40.1', 'LEGACY-9'];
		expect(nextAcquisitionNumber(used, 2026)).toBe(4);
		expect(nextAcquisitionNumber(used, 2027)).toBe(1);
		expect(nextItemNumber(used, 2026, 3)).toBe(3);
	});

	it('letters assembly parts', () => {
		expect(partLetter(0)).toBe('a');
		expect(partLetter(25)).toBe('z');
		expect(partLetter(26)).toBe('aa');
		expect(partLetter(27)).toBe('ab');
	});

	it('validates accession numbers', () => {
		expect(validAccessionNumber('2026.1.1')).toBeNull();
		expect(validAccessionNumber(' ')).not.toBeNull();
		expect(validAccessionNumber('2026 1 1')).not.toBeNull();
	});

	it('normalises, validates and suggests location codes', () => {
		expect(normaliseLocationCode(' store a ')).toBe('STORE-A');
		expect(validLocationCode('Store A')).toBeNull();
		expect(validLocationCode('bad code!')).not.toBeNull();
		expect(suggestLocationCode('Gallery 2: Case 1')).toBe('GALLERY-2-CASE-1');
	});
});
