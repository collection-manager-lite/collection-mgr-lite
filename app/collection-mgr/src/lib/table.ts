/**
 * Shared by the staff app's tables and the server loads behind them.
 * Server paged tables keep their state in the address so a reload, a bookmark,
 * the CSV export and label printing all see the same sort and filters.
 */

/** Rows per page a person can choose under any table. */
export const PAGE_SIZES = [10, 25, 50, 100] as const;

export type SortDir = 'asc' | 'desc';

export interface TableQuery<K extends string = string> {
	/** Column to sort by, or null for the table's usual order. */
	sort: K | null;
	dir: SortDir;
	page: number;
	pageSize: number;
}

/**
 * Read ?sort=, ?dir=, ?page= and ?size= from an address. Only sort keys in
 * `sorts` are accepted, so nothing from the address reaches SQL unchecked.
 */
export function tableQuery<K extends string>(sp: URLSearchParams, sorts: readonly K[], defaultSize = 25): TableQuery<K> {
	const s = sp.get('sort');
	const size = Number(sp.get('size'));
	return {
		sort: s && (sorts as readonly string[]).includes(s) ? (s as K) : null,
		dir: sp.get('dir') === 'desc' ? 'desc' : 'asc',
		page: Math.max(1, Number(sp.get('page')) || 1),
		pageSize: (PAGE_SIZES as readonly number[]).includes(size) ? size : defaultSize
	};
}

/** A date filter from a table heading: either end may be open. Dates are ISO (YYYY-MM-DD). */
export interface DateRange {
	from: string | null;
	to: string | null;
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Read a date filter written as "from..to" (for example 2026-01-01..2026-03-31, or 2026-01-01.. for "from"). */
export function parseDateRange(v: string | null | undefined): DateRange | null {
	if (!v) return null;
	const [a = '', b = ''] = v.split('..');
	const from = ISO_DAY.test(a) ? a : null;
	const to = ISO_DAY.test(b) ? b : null;
	return from || to ? { from, to } : null;
}

/** Write a date range as `from..to` for the address bar. */
export function formatDateRange(r: DateRange): string {
	return `${r.from ?? ''}..${r.to ?? ''}`;
}

/** Is an ISO day inside a range (both ends included)? */
export function inDateRange(day: string | null | undefined, r: DateRange): boolean {
	if (!day) return false;
	const d = day.slice(0, 10);
	return (!r.from || d >= r.from) && (!r.to || d <= r.to);
}

/** Escape a search term for ILIKE and wrap it in wildcards. */
export function likePattern(q: string): string {
	return `%${q.trim().replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}
