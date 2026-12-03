import { describe, expect, it } from 'vitest';
import { settingDefaults } from '../../packages/db/src/settings.ts';
import {
	clampHappenedAt,
	isMisplaced,
	isWithin,
	itemResult,
	locationScope,
	matchCode,
	newerWins,
	parseScanCode,
	progressPercent
} from '../src/lib/stocktake.ts';

// Store (1) > Bay A (2) > Shelf 1 (3), Shelf 2 (4); Gallery (5)
const parents = new Map<number, number | null>([
	[1, null],
	[2, 1],
	[3, 2],
	[4, 2],
	[5, null]
]);

describe('stocktake labels', () => {
	it('reads barcodes, QR code addresses and typed numbers', () => {
		expect(parseScanCode(' OBJ-000123 ')).toBe('OBJ-000123');
		expect(parseScanCode('https://museum.example.org/objects/OBJ-000123/')).toBe('OBJ-000123');
		expect(parseScanCode('http://192.168.68.100/objects/OBJ-000007')).toBe('OBJ-000007');
		expect(parseScanCode('https://x.org/objects/2026.3.1a/?ref=label')).toBe('2026.3.1a');
		expect(parseScanCode('')).toBe('');
	});
	it('matches object numbers first, then accession numbers, ignoring case', () => {
		const objs = [
			{ id: 1, objectNumber: 'OBJ-000001', accessionNumber: '2026.1.1' },
			{ id: 2, objectNumber: 'OBJ-000002', accessionNumber: 'OBJ-000001' }
		];
		expect(matchCode('obj-000001', objs)?.id).toBe(1);
		expect(matchCode('2026.1.1', objs)?.id).toBe(1);
		expect(matchCode('https://x.org/objects/OBJ-000002/', objs)?.id).toBe(2);
		expect(matchCode('NOPE', objs)).toBeNull();
	});
});

describe('stocktake places', () => {
	it('works out a location and everything inside it', () => {
		expect(isWithin(3, 1, parents)).toBe(true);
		expect(isWithin(5, 1, parents)).toBe(false);
		expect(locationScope(2, true, parents).sort()).toEqual([2, 3, 4]);
		expect(locationScope(2, false, parents)).toEqual([2]);
	});
	it('flags objects found away from their recorded place', () => {
		// Recorded on Shelf 1, found while checking the whole store: fine.
		expect(isMisplaced(3, 1, parents)).toBe(false);
		// Recorded on Shelf 1, found on Shelf 2: misplaced.
		expect(isMisplaced(3, 4, parents)).toBe(true);
		// Recorded in the Gallery, found in the store: misplaced.
		expect(isMisplaced(5, 1, parents)).toBe(true);
		expect(isMisplaced(3, null, parents)).toBe(false);
	});
});

describe('stocktake results', () => {
	it('gives each object one result', () => {
		const base = { expected: true, found: false, misplaced: false, review: null };
		expect(itemResult(base, 'open')).toBe('pending');
		expect(itemResult(base, 'finished')).toBe('missing');
		expect(itemResult({ ...base, found: true }, 'open')).toBe('found');
		expect(itemResult({ ...base, found: true, misplaced: true }, 'finished')).toBe('misplaced');
		expect(itemResult({ ...base, found: true, review: 'moved' }, 'finished')).toBe('misplaced');
		// Found here unexpectedly, then unticked: on no list.
		expect(itemResult({ ...base, expected: false }, 'open')).toBeNull();
	});
	it('lets the latest action win and keeps device clocks honest', () => {
		expect(newerWins(null, '2026-12-04T10:00:00Z')).toBe(true);
		expect(newerWins('2026-12-04T10:00:00Z', '2026-12-04T10:00:01Z')).toBe(true);
		expect(newerWins('2026-12-04T10:00:00Z', '2026-12-04T10:00:00Z')).toBe(false);
		expect(newerWins('2026-12-04T10:00:00Z', '2026-12-04T09:00:00Z')).toBe(false);
		const start = new Date('2026-12-04T09:00:00Z');
		const now = new Date('2026-12-04T12:00:00Z');
		expect(clampHappenedAt('2026-12-05T00:00:00Z', start, now)).toEqual(now);
		expect(clampHappenedAt('2026-12-01T00:00:00Z', start, now)).toEqual(start);
		expect(clampHappenedAt('garbage', start, now)).toEqual(now);
		expect(clampHappenedAt('2026-12-04T10:30:00Z', start, now)).toEqual(new Date('2026-12-04T10:30:00Z'));
	});
	it('never shows 100% until everything is found', () => {
		expect(progressPercent(0, 0)).toBe(0);
		expect(progressPercent(199, 200)).toBe(99);
		expect(progressPercent(200, 200)).toBe(100);
	});
	it('has configurable defaults', () => {
		expect(settingDefaults.stocktake).toMatchObject({ includeSublocations: true, partsWithWhole: true, markMissing: true, updateCondition: true, refreshSeconds: 15 });
		expect(settingDefaults.numbering.stocktakePrefix).toBe('ST-');
	});
});
