<script lang="ts" module>
	import type { CellValue } from './types.ts';

	/** Sort numbers and dates by value and text the way people read it (A2 before A10, case ignored). */
	export function compareValues(a: CellValue, b: CellValue): number {
		const x = a instanceof Date ? a.getTime() : a;
		const y = b instanceof Date ? b.getTime() : b;
		if (typeof x === 'number' && typeof y === 'number') return x - y;
		if (typeof x === 'boolean' && typeof y === 'boolean') return Number(x) - Number(y);
		return String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
	}
</script>

<script lang="ts" generics="T">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { createSvelteTable, FlexRender, renderSnippet } from '#lib/components/ui/data-table/index.ts';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { dayIn, formatDay } from '#lib/format.ts';
	import { inDateRange, PAGE_SIZES, parseDateRange } from '#lib/table.ts';
	import { cn } from '#lib/utils.ts';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import Columns3 from '@lucide/svelte/icons/columns-3';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import X from '@lucide/svelte/icons/x';
	import {
		getCoreRowModel,
		getFilteredRowModel,
		getPaginationRowModel,
		getSortedRowModel,
		type ColumnDef,
		type ColumnFiltersState,
		type PaginationState,
		type SortingState,
		type Updater,
		type VisibilityState
	} from '@tanstack/table-core';
	import { untrack, type Snippet } from 'svelte';
	import ColumnFilter from './column-filter.svelte';
	import { clearTable, loadTable, patchTable } from './storage.ts';
	import type { DataColumn, ServerPage } from './types.ts';

	/**
	 * Table cells do not wrap by default, so a cell held to a max width spills its text into the
	 * next column. Cells that truncate stay on one line; any other capped cell (usually a title)
	 * wraps inside its own column instead. Fix for long object titles (the Team, 13 December 2026).
	 */
	function cellClasses(colClass?: string, cellClass?: string): string {
		const capped = /(^|\s)max-w-/.test(cellClass ?? '') && !/(^|\s)truncate(\s|$)/.test(cellClass ?? '');
		return cn(colClass, cellClass, capped && 'min-w-48 whitespace-normal break-words');
	}

	/** Shows the whole text on hover when a truncated cell is cut off. */
	function showFullText(e: MouseEvent) {
		const td = e.currentTarget as HTMLElement;
		if (td.scrollWidth > td.clientWidth) td.title = td.textContent?.trim() ?? '';
		else td.removeAttribute('title');
	}

	interface Props {
		/** Unique per table (and per tab, when tabs change the columns). Used to remember the view. */
		id: string;
		columns: DataColumn<T>[];
		rows: T[];
		rowKey: (row: T) => string | number;
		/** Renders a cell. Columns the snippet does not handle can fall back to `value`. */
		cell?: Snippet<[{ row: T; id: string; value: CellValue }]>;
		/** Renders headings for columns marked customHead. */
		head?: Snippet<[{ id: string }]>;
		rowClass?: (row: T) => string;
		/** Plural noun for "Showing 1 to 25 of 80 objects". */
		noun?: string;
		/** Server paged: sorting, filters and pages live in the address and the server does the work. */
		server?: ServerPage;
		/** Server paged: other address parameters to remember with the view, such as the search box. */
		remember?: string[];
		/** Phone layout. Replaces the table below the md breakpoint; sorting and paging still apply. */
		mobile?: Snippet<[T[]]>;
		/** Shown in place of the table when there are no rows at all (before filtering in the browser). */
		empty?: Snippet;
		/** Extra controls at the start of the table's toolbar. */
		toolbar?: Snippet;
		class?: string;
	}

	let { id, columns, rows, rowKey, cell, head, rowClass, noun = 'rows', server, remember = [], mobile, empty, toolbar, class: className }: Props = $props();

	const userId = $derived(String(page.data.user?.id ?? 'anon'));
	const defaultSize = $derived(Number(page.data.tablePageSize) || 25);
	const isServer = $derived(!!server);
	const paramOf = (c: DataColumn<T>) => c.param ?? c.id;
	const colById = (cid: string) => columns.find((c) => c.id === cid);
	const canSort = (c: DataColumn<T>) => c.sortable ?? !c.srOnly;

	// Browser tables keep their own state; server tables read theirs from the address.
	let sorting = $state<SortingState>([]);
	let columnFilters = $state<ColumnFiltersState>([]);
	// svelte-ignore state_referenced_locally
	let pagination = $state<PaginationState>({ pageIndex: 0, pageSize: Number(page.data.tablePageSize) || 25 });
	let columnVisibility = $state<VisibilityState>({});

	const urlSorting = $derived.by<SortingState>(() => {
		const s = page.url.searchParams.get('sort');
		return s && colById(s) ? [{ id: s, desc: page.url.searchParams.get('dir') === 'desc' }] : [];
	});
	const urlFilters = $derived<ColumnFiltersState>(
		columns.filter((c) => c.filter && page.url.searchParams.get(paramOf(c))).map((c) => ({ id: c.id, value: page.url.searchParams.get(paramOf(c))! }))
	);
	const currentSorting = $derived(isServer ? urlSorting : sorting);
	const currentFilters = $derived(isServer ? urlFilters : columnFilters);
	const persistKeys = $derived(['sort', 'dir', 'size', ...columns.filter((c) => c.filter).map(paramOf), ...remember]);

	function filterMatches(c: DataColumn<T>, v: CellValue, wanted: string) {
		if (c.filter === 'select') return String(v ?? '') === wanted;
		if (c.filter === 'date') {
			const r = parseDateRange(wanted);
			if (!r) return true;
			const day = v instanceof Date ? dayIn(v, page.data.dates?.timeZone ?? 'UTC') : typeof v === 'string' ? v : null;
			return inDateRange(day, r);
		}
		return String(v ?? '')
			.toLowerCase()
			.includes(wanted.toLowerCase());
	}

	const defs = $derived<ColumnDef<T>[]>(
		columns.map((c) => ({
			id: c.id,
			accessorFn: (r: T) => c.value?.(r) ?? undefined,
			header: c.header,
			enableSorting: canSort(c),
			enableColumnFilter: !!c.filter,
			enableHiding: c.hideable ?? !c.srOnly,
			sortUndefined: 'last',
			sortingFn: (a, b, cid) => compareValues(a.getValue(cid), b.getValue(cid)),
			filterFn: (row, cid, wanted) => filterMatches(c, row.getValue(cid), String(wanted)),
			cell: (ctx) => renderSnippet(cellRenderer, { row: ctx.row.original, id: c.id, value: ctx.getValue() as CellValue })
		}))
	);

	const resolve = <V,>(u: Updater<V>, old: V): V => (typeof u === 'function' ? (u as (o: V) => V)(old) : u);

	const table = createSvelteTable({
		get data() {
			return rows;
		},
		get columns() {
			return defs;
		},
		getRowId: (r) => String(rowKey(r)),
		state: {
			get sorting() {
				return currentSorting;
			},
			get columnFilters() {
				return currentFilters;
			},
			get pagination() {
				return server ? { pageIndex: server.page - 1, pageSize: server.pageSize } : pagination;
			},
			get columnVisibility() {
				return columnVisibility;
			}
		},
		get manualSorting() {
			return isServer;
		},
		get manualFiltering() {
			return isServer;
		},
		get manualPagination() {
			return isServer;
		},
		get pageCount() {
			return server ? server.pages : undefined;
		},
		autoResetPageIndex: false,
		onSortingChange: (u) => setSorting(resolve(u, currentSorting)),
		onColumnFiltersChange: (u) => setFilters(resolve(u, currentFilters)),
		onPaginationChange: (u) => {
			if (isServer) return;
			pagination = resolve(u, pagination);
			saveClient();
		},
		onColumnVisibilityChange: (u) => {
			columnVisibility = resolve(u, columnVisibility);
			patchTable(userId, id, { hidden: hiddenIds() });
		},
		getCoreRowModel: getCoreRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getFilteredRowModel: getFilteredRowModel(),
		getPaginationRowModel: getPaginationRowModel()
	});

	const hiddenIds = () => Object.entries(columnVisibility).filter(([, on]) => !on).map(([k]) => k);

	function saveClient() {
		patchTable(userId, id, {
			sorting: $state.snapshot(sorting),
			filters: columnFilters.map((f) => ({ id: f.id, value: String(f.value) })),
			pageSize: pagination.pageSize
		});
	}

	/** Change the address for a server table, remembering the new view first. */
	function navigate(change: (sp: URLSearchParams) => void, opts: { replace?: boolean; keepPage?: boolean } = {}) {
		const u = new URL(page.url.href);
		change(u.searchParams);
		if (!opts.keepPage) u.searchParams.delete('page');
		patchTable(userId, id, { params: pick(u.searchParams) });
		goto(u.pathname + u.search, { reset: false, replace: !!opts.replace });
	}
	function pick(sp: { get(k: string): string | null }) {
		const out: Record<string, string> = {};
		for (const k of persistKeys) {
			const v = sp.get(k);
			if (v) out[k] = v;
		}
		return out;
	}

	function setSorting(next: SortingState) {
		if (isServer) {
			navigate((sp) => {
				if (next[0]) {
					sp.set('sort', next[0].id);
					sp.set('dir', next[0].desc ? 'desc' : 'asc');
				} else {
					sp.delete('sort');
					sp.delete('dir');
				}
			});
		} else {
			sorting = next;
			pagination.pageIndex = 0;
			saveClient();
		}
	}
	function setFilters(next: ColumnFiltersState) {
		if (isServer) {
			navigate(
				(sp) => {
					for (const c of columns.filter((x) => x.filter)) {
						const v = next.find((f) => f.id === c.id)?.value;
						if (v) sp.set(paramOf(c), String(v));
						else sp.delete(paramOf(c));
					}
				},
				{ replace: true }
			);
		} else {
			columnFilters = next;
			pagination.pageIndex = 0;
			saveClient();
		}
	}
	function setFilter(cid: string, value: string) {
		const rest = currentFilters.filter((f) => f.id !== cid);
		setFilters(value ? [...rest, { id: cid, value }] : rest);
	}
	function cycleSort(cid: string) {
		const cur = currentSorting.find((s) => s.id === cid);
		setSorting(!cur ? [{ id: cid, desc: false }] : !cur.desc ? [{ id: cid, desc: true }] : []);
	}
	function setPageSize(n: number) {
		if (isServer) navigate((sp) => (n === defaultSize ? sp.delete('size') : sp.set('size', String(n))));
		else {
			pagination = { pageIndex: 0, pageSize: n };
			saveClient();
		}
	}

	/** Back to the table's usual order, no filters, every column and the default page size. */
	export function reset() {
		columnVisibility = {};
		clearTable(userId, id);
		if (isServer) {
			navigate((sp) => {
				for (const k of persistKeys) sp.delete(k);
			});
			patchTable(userId, id, { params: {} });
		} else {
			sorting = [];
			columnFilters = [];
			pagination = { pageIndex: 0, pageSize: defaultSize };
		}
	}

	// Bring back the remembered view when someone arrives at this table (or switches to its tab).
	// After that, every change is saved as it happens.
	let settledFor: string | null = null;
	$effect(() => {
		const tid = id;
		const url = page.url;
		const keys = persistKeys;
		untrack(() => {
			if (settledFor === tid) {
				if (isServer) patchTable(userId, tid, { params: pick(url.searchParams) });
				return;
			}
			settledFor = tid;
			const saved = loadTable(userId, tid);
			const known = new Set(columns.map((c) => c.id));
			columnVisibility = Object.fromEntries((saved?.hidden ?? []).filter((k) => known.has(k)).map((k) => [k, false]));
			if (isServer) {
				const hasState = keys.some((k) => url.searchParams.has(k));
				const params = saved?.params ?? {};
				if (!hasState && Object.keys(params).length) {
					const u = new URL(url.href);
					for (const [k, v] of Object.entries(params)) if (keys.includes(k)) u.searchParams.set(k, v);
					goto(u.pathname + u.search, { reset: false, replace: true });
				} else patchTable(userId, tid, { params: pick(url.searchParams) });
			} else if (saved) {
				sorting = (saved.sorting ?? []).filter((s) => known.has(s.id));
				columnFilters = (saved.filters ?? []).filter((f) => known.has(f.id) && f.value);
				pagination = { pageIndex: 0, pageSize: (PAGE_SIZES as readonly number[]).includes(saved.pageSize ?? 0) ? saved.pageSize! : defaultSize };
			}
		});
	});

	const visibleRows = $derived(table.getRowModel().rows);
	const shownCount = $derived(isServer ? server!.total : table.getFilteredRowModel().rows.length);
	const pageIndex = $derived(isServer ? server!.page - 1 : pagination.pageIndex);
	const pageSize = $derived(isServer ? server!.pageSize : pagination.pageSize);
	const pageCount = $derived(Math.max(1, isServer ? server!.pages : Math.ceil(shownCount / pageSize)));
	const from = $derived(shownCount === 0 ? 0 : pageIndex * pageSize + 1);
	const to = $derived(Math.min(shownCount, (pageIndex + 1) * pageSize));
	const dirty = $derived(
		currentSorting.length > 0 ||
			currentFilters.length > 0 ||
			Object.values(columnVisibility).some((v) => !v) ||
			(isServer ? persistKeys.some((k) => page.url.searchParams.has(k)) : pagination.pageSize !== defaultSize)
	);
	const hideable = $derived(table.getAllLeafColumns().filter((c) => c.getCanHide()));
	const sortable = $derived(columns.filter(canSort));

	function pageHref(n: number) {
		const u = new URL(page.url.href);
		if (n <= 1) u.searchParams.delete('page');
		else u.searchParams.set('page', String(n));
		return u.pathname + u.search;
	}
	function filterLabel(c: DataColumn<T>, v: string) {
		if (c.filter === 'date') {
			const r = parseDateRange(v);
			const f = page.data.dates?.format ?? 'YYYY-MM-DD';
			if (!r) return v;
			if (r.from && r.to) return r.from === r.to ? formatDay(r.from, f) : `${formatDay(r.from, f)} to ${formatDay(r.to, f)}`;
			return r.from ? `on or after ${formatDay(r.from, f)}` : `on or before ${formatDay(r.to, f)}`;
		}
		return c.options?.find((o) => o.value === v)?.label ?? v;
	}
	function mobileSort(v: string) {
		if (!v) return setSorting([]);
		const [cid, dir] = v.split(':');
		setSorting([{ id: cid, desc: dir === 'desc' }]);
	}
</script>

{#snippet cellRenderer({ row, id: cid, value }: { row: T; id: string; value: CellValue })}
	{#if cell}{@render cell({ row, id: cid, value })}{:else}{value ?? ''}{/if}
{/snippet}

<div class={className}>
	<div class="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-sm">
		{@render toolbar?.()}
		{#each currentFilters as f (f.id)}
			{@const c = colById(f.id)}
			{#if c}
				<span class="inline-flex items-center gap-1 rounded-full border bg-muted/50 py-0.5 pr-1 pl-2.5 text-xs">
					<span class="text-muted-foreground">{c.header}:</span>
					<span class="max-w-40 truncate font-medium">{filterLabel(c, String(f.value))}</span>
					<button type="button" class="rounded-full p-0.5 hover:bg-muted" onclick={() => setFilter(f.id, '')} aria-label="Remove the {c.header.toLowerCase()} filter">
						<X class="size-3" />
					</button>
				</span>
			{/if}
		{/each}
		{#if mobile}
			<!-- On a phone the headings are hidden, so their filters sit here. -->
			{#each columns.filter((c) => c.filter) as c (c.id)}
				<span class="md:hidden">
					<ColumnFilter column={c} value={String(currentFilters.find((f) => f.id === c.id)?.value ?? '')} onchange={(v) => setFilter(c.id, v)} debounce={isServer ? 500 : 150} showLabel />
				</span>
			{/each}
		{/if}
		<span class="flex-1"></span>
		{#if mobile && sortable.length}
			<NativeSelect
				class="md:hidden"
				value={currentSorting[0] ? `${currentSorting[0].id}:${currentSorting[0].desc ? 'desc' : 'asc'}` : ''}
				onchange={(e) => mobileSort(e.currentTarget.value)}
				aria-label="Sort"
			>
				<option value="">Usual order</option>
				{#each sortable as c (c.id)}
					<option value="{c.id}:asc">{c.header}, first to last</option>
					<option value="{c.id}:desc">{c.header}, last to first</option>
				{/each}
			</NativeSelect>
		{/if}
		{#if dirty}
			<Button variant="ghost" size="sm" onclick={reset} title="Usual order, no filters, all columns"><RotateCcw /> Reset view</Button>
		{/if}
		{#if hideable.length}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					{#snippet child({ props })}
						<Button {...props} variant="outline" size="sm" class={mobile ? 'hidden md:inline-flex' : ''}><Columns3 /> Columns</Button>
					{/snippet}
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end" class="w-48">
					<DropdownMenu.Label>Show columns</DropdownMenu.Label>
					{#each hideable as col (col.id)}
						<DropdownMenu.CheckboxItem checked={col.getIsVisible()} onCheckedChange={(v) => col.toggleVisibility(!!v)} closeOnSelect={false}>
							{colById(col.id)?.header ?? col.id}
						</DropdownMenu.CheckboxItem>
					{/each}
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		{/if}
	</div>

	{#if rows.length === 0 && empty && currentFilters.length === 0}
		{@render empty()}
	{:else}
		<div class={mobile ? 'hidden md:block' : ''}>
			<Table.Root>
				<Table.Header>
					{#each table.getHeaderGroups() as group (group.id)}
						<Table.Row>
							{#each group.headers as h (h.id)}
								{@const c = colById(h.column.id)!}
								{@const dir = h.column.getIsSorted()}
								<Table.Head class={c.class} aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : undefined}>
									{#if c.customHead && head}
										{@render head({ id: c.id })}
									{:else if c.srOnly}
										<span class="sr-only">{c.header}</span>
									{:else}
										<div class="flex items-center gap-0.5">
											{#if h.column.getCanSort()}
												<button
													type="button"
													class="-ml-2 inline-flex h-7 items-center gap-1 rounded-md px-2 hover:bg-muted"
													onclick={() => cycleSort(c.id)}
													title={dir === 'asc' ? 'Sorted first to last. Click to reverse.' : dir === 'desc' ? 'Sorted last to first. Click for the usual order.' : `Sort by ${c.header.toLowerCase()}`}
												>
													{c.header}
													{#if dir === 'asc'}<ArrowUp class="size-3.5" />{:else if dir === 'desc'}<ArrowDown class="size-3.5" />{:else}<ChevronsUpDown class="size-3.5 opacity-40" />{/if}
												</button>
											{:else}
												{c.header}
											{/if}
											{#if c.filter}
												<ColumnFilter
													column={c}
													value={String(currentFilters.find((f) => f.id === c.id)?.value ?? '')}
													onchange={(v) => setFilter(c.id, v)}
													debounce={isServer ? 500 : 150}
												/>
											{/if}
										</div>
									{/if}
								</Table.Head>
							{/each}
						</Table.Row>
					{/each}
				</Table.Header>
				<Table.Body>
					{#each visibleRows as r (r.id)}
						<Table.Row class={rowClass?.(r.original)}>
							{#each r.getVisibleCells() as c (c.id)}
								{@const col = colById(c.column.id)}
								<Table.Cell class={cellClasses(col?.class, col?.cellClass)} onmouseenter={col?.cellClass?.includes('truncate') ? showFullText : undefined}>
									<FlexRender content={c.column.columnDef.cell} context={c.getContext()} />
								</Table.Cell>
							{/each}
						</Table.Row>
					{:else}
						<Table.Row>
							<Table.Cell colspan={table.getVisibleLeafColumns().length} class="py-8 text-center text-muted-foreground">
								Nothing matches these filters. <button type="button" class="underline" onclick={reset}>Reset view</button>
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		{#if mobile}
			<div class="md:hidden">
				{#if visibleRows.length}
					{@render mobile(visibleRows.map((r) => r.original))}
				{:else}
					<p class="px-4 py-8 text-center text-sm text-muted-foreground">
						Nothing matches these filters. <button type="button" class="underline" onclick={reset}>Reset view</button>
					</p>
				{/if}
			</div>
		{/if}

		<div class="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm text-muted-foreground">
			<span>Showing {from} to {to} of {shownCount} {noun}</span>
			<div class="flex flex-wrap items-center gap-2">
				{#if shownCount > PAGE_SIZES[0] || pageSize !== defaultSize}
					<label class="flex items-center gap-2">
						Rows per page
						<NativeSelect value={String(pageSize)} onchange={(e) => setPageSize(Number(e.currentTarget.value))} aria-label="Rows per page">
							{#each PAGE_SIZES as n (n)}<option value={String(n)}>{n}</option>{/each}
						</NativeSelect>
					</label>
				{/if}
				{#if pageCount > 1}
					<span>Page {pageIndex + 1} of {pageCount}</span>
					{#if isServer}
						<Button variant="outline" size="sm" href={pageIndex > 0 ? pageHref(pageIndex) : undefined} disabled={pageIndex <= 0} data-sveltekit-noscroll>Previous</Button>
						<Button variant="outline" size="sm" href={pageIndex + 1 < pageCount ? pageHref(pageIndex + 2) : undefined} disabled={pageIndex + 1 >= pageCount} data-sveltekit-noscroll
							>Next</Button
						>
					{:else}
						<Button variant="outline" size="sm" onclick={() => table.previousPage()} disabled={!table.getCanPreviousPage()}>Previous</Button>
						<Button variant="outline" size="sm" onclick={() => table.nextPage()} disabled={!table.getCanNextPage()}>Next</Button>
					{/if}
				{/if}
			</div>
		</div>
	{/if}
</div>
