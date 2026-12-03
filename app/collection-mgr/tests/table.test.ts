import { describe, expect, it } from 'vitest';
import { inDateRange, likePattern, parseDateRange, tableQuery } from '../src/lib/table.ts';

describe('tableQuery', () => {
	const sorts = ['number', 'title'] as const;
	it('reads sort, direction, page and page size', () => {
		const t = tableQuery(new URLSearchParams('sort=title&dir=desc&page=3&size=50'), sorts);
		expect(t).toEqual({ sort: 'title', dir: 'desc', page: 3, pageSize: 50 });
	});
	it('ignores sort keys that are not listed, so nothing unchecked reaches SQL', () => {
		expect(tableQuery(new URLSearchParams('sort=password;drop'), sorts).sort).toBeNull();
	});
	it('falls back to the default page size for sizes not offered', () => {
		expect(tableQuery(new URLSearchParams('size=5000'), sorts, 10).pageSize).toBe(10);
		expect(tableQuery(new URLSearchParams(''), sorts).pageSize).toBe(25);
	});
	it('defaults to ascending and page 1', () => {
		const t = tableQuery(new URLSearchParams('dir=sideways&page=-4'), sorts);
		expect(t.dir).toBe('asc');
		expect(t.page).toBe(1);
	});
});

describe('likePattern', () => {
	it('escapes wildcards typed into a filter', () => {
		expect(likePattern(' 50%_off ')).toBe('%50\\%\\_off%');
	});
});

describe('date ranges', () => {
	it('reads from..to with either end open', () => {
		expect(parseDateRange('2026-01-01..2026-03-31')).toEqual({ from: '2026-01-01', to: '2026-03-31' });
		expect(parseDateRange('2026-01-01..')).toEqual({ from: '2026-01-01', to: null });
		expect(parseDateRange('..2026-03-31')).toEqual({ from: null, to: '2026-03-31' });
	});
	it('ignores anything that is not an ISO date', () => {
		expect(parseDateRange("1;drop..x")).toBeNull();
		expect(parseDateRange('')).toBeNull();
	});
	it('includes both ends', () => {
		const r = { from: '2026-01-01', to: '2026-01-31' };
		expect(inDateRange('2026-01-01', r)).toBe(true);
		expect(inDateRange('2026-01-31T23:00:00Z', r)).toBe(true);
		expect(inDateRange('2026-02-01', r)).toBe(false);
		expect(inDateRange(null, r)).toBe(false);
	});
});
