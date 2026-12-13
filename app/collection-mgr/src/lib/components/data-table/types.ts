/**
 * Types for DataTable columns and server paged results, shared by the component and the
 * pages that use it.
 */

export type CellValue = string | number | boolean | Date | null | undefined;

/** One column of a DataTable. */
export interface DataColumn<T> {
	/** Stable id. Server paged tables send it as ?sort=<id>. */
	id: string;
	/** Heading text, also used in the Columns menu and filter chips. */
	header: string;
	/** Keep the heading for screen readers only (checkbox, image and action columns). */
	srOnly?: boolean;
	/** The page renders this heading itself through the table's `head` snippet (for example "select all"). */
	customHead?: boolean;
	/** The value used to sort and filter in the browser, and shown when the page has no cell snippet for it. */
	value?: (row: T) => CellValue;
	/** Clicking the heading sorts. Defaults to true for columns with a visible heading. */
	sortable?: boolean;
	/**
	 * A filter in the heading: free text ("contains"), a pick from `options`, or a date range
	 * (From and To). Date columns' `value` returns a Date (a moment, compared in the Admin time zone)
	 * or an ISO day string.
	 */
	filter?: 'text' | 'select' | 'date';
	options?: { value: string; label: string }[];
	/** Server paged tables: the address parameter the filter is sent as. Defaults to the id. */
	param?: string;
	/** Can be hidden from the Columns menu. Defaults to true for columns with a visible heading. */
	hideable?: boolean;
	/** Classes for both the heading and the cells, for example "hidden md:table-cell". */
	class?: string;
	/**
	 * Classes for the cells only. A max width ("max-w-72") makes long text wrap inside the column;
	 * add "truncate" to keep it on one line instead, with the full text shown on hover.
	 */
	cellClass?: string;
}

/** Server paged tables: what the server returned for this page. */
export interface ServerPage {
	page: number;
	pages: number;
	total: number;
	pageSize: number;
}
