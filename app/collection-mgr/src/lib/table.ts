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

/** Escape a search term for ILIKE and wrap it in wildcards. */
export function likePattern(q: string): string {
	return `%${q.trim().replace(/[\\%_]/g, (c) => '\\' + c)}%`;
}
