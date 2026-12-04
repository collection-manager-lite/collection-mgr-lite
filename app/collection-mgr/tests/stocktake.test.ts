import { describe, expect, it } from 'vitest';
import { settingDefaults } from '../../packages/db/src/settings.ts';
import { phoneName } from '../src/lib/server/stocktake.ts';
import {
	clampHappenedAt,
	clockIsOff,
	clockOffsetMs,
	conditionChanges,
	correctedNow,
	stocktakesToForget,
	waitedTooLong,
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
		expect(settingDefaults.stocktake).toMatchObject({ phoneKeepDays: 30, waitingWarnHours: 24, clockWarnMinutes: 2 });
	});
});

describe('stocktake phones offline', () => {
	it('works out how far a phone clock is out, from the middle of the request', () => {
		const server = Date.parse('2026-12-04T10:00:00Z');
		// Phone 3 minutes fast; the request took 400 ms.
		expect(clockOffsetMs(server + 180_000 - 200, server + 180_000 + 200, new Date(server).toISOString())).toBe(180_000);
		expect(clockOffsetMs(10, 5, new Date().toISOString())).toBeNull();
		expect(clockOffsetMs(0, 1, 'garbage')).toBeNull();
		expect(correctedNow(180_000, server + 180_000)).toBe('2026-12-04T10:00:00.000Z');
		expect(correctedNow(null, server)).toBe('2026-12-04T10:00:00.000Z');
	});
	it('warns only past the configured limits, and 0 turns warnings off', () => {
		expect(clockIsOff(119_000, 2)).toBe(false);
		expect(clockIsOff(-121_000, 2)).toBe(true);
		expect(clockIsOff(10_000_000, 0)).toBe(false);
		const now = Date.parse('2026-12-04T10:00:00Z');
		expect(waitedTooLong('2026-12-03T09:00:00Z', 24, now)).toBe(true);
		expect(waitedTooLong('2026-12-03T11:00:00Z', 24, now)).toBe(false);
		expect(waitedTooLong('2026-12-01T00:00:00Z', 0, now)).toBe(false);
		expect(waitedTooLong(null, 24, now)).toBe(false);
	});
	it('forgets only closed stocktakes with nothing waiting, after the keep period', () => {
		const now = Date.parse('2026-12-31T00:00:00Z');
		const kept = [
			{ id: 1, status: 'finished' as const, fetchedAt: '2026-11-01T00:00:00Z', waiting: 0 },
			{ id: 2, status: 'finished' as const, fetchedAt: '2026-11-01T00:00:00Z', waiting: 3 },
			{ id: 3, status: 'open' as const, fetchedAt: '2026-10-01T00:00:00Z', waiting: 0 },
			{ id: 4, status: 'cancelled' as const, fetchedAt: '2026-12-20T00:00:00Z', waiting: 0 }
		];
		expect(stocktakesToForget(kept, 30, now)).toEqual([1]);
		expect(stocktakesToForget(kept, 0, now)).toEqual([]);
	});
	it('names phones in plain words for the stocktake page', () => {
		expect(phoneName('Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 Mobile Safari/537.36')).toBe('Android phone');
		expect(phoneName('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('iPhone');
		expect(phoneName(null)).toBe('Device');
	});
});

describe('stocktake condition checks', () => {
	const cur = { conditionId: 1, conditionNote: 'Old note', conditionDate: '2025-01-01' };
	it('brings the condition, its note and the day found onto the object', () => {
		expect(conditionChanges(cur, { conditionId: 2, note: ' Chip on rim ' }, '2026-12-05')).toEqual({ conditionId: 2, conditionNote: 'Chip on rim', conditionDate: '2026-12-05' });
	});
	it('updates the note and date from a note alone, and keeps the note when only a condition is picked', () => {
		expect(conditionChanges(cur, { conditionId: null, note: 'Loose handle' }, '2026-12-05')).toEqual({ conditionNote: 'Loose handle', conditionDate: '2026-12-05' });
		expect(conditionChanges(cur, { conditionId: 2, note: null }, '2026-12-05')).toEqual({ conditionId: 2, conditionDate: '2026-12-05' });
	});
	it('changes nothing when nothing was recorded or it already matches', () => {
		expect(conditionChanges(cur, { conditionId: null, note: '  ' }, '2026-12-05')).toBeNull();
		expect(conditionChanges(cur, { conditionId: 1, note: 'Old note' }, '2025-01-01')).toBeNull();
	});
});
