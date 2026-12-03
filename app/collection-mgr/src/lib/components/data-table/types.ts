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
	/** A filter in the heading: free text ("contains") or a pick from `options`. */
	filter?: 'text' | 'select';
	options?: { value: string; label: string }[];
	/** Server paged tables: the address parameter the filter is sent as. Defaults to the id. */
	param?: string;
	/** Can be hidden from the Columns menu. Defaults to true for columns with a visible heading. */
	hideable?: boolean;
	/** Classes for both the heading and the cells, for example "hidden md:table-cell". */
	class?: string;
	cellClass?: string;
}

/** Server paged tables: what the server returned for this page. */
export interface ServerPage {
	page: number;
	pages: number;
	total: number;
	pageSize: number;
}
