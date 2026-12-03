<script lang="ts">
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import StocktakeStatusBadge from '#lib/components/records/stocktake-status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { formatDate } from '#lib/format.ts';
	import { progressPercent, STOCKTAKE_STATUS_LABELS, type StocktakeStatus } from '#lib/stocktake.ts';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	type Row = (typeof data.rows)[number];
	const day = (v: Date | string | null) => (v ? formatDate(v, data.display.dateFormat, data.display.timeZone) : '');
	const open = $derived(data.rows.filter((r) => r.status === 'open').length);
	const lastFinished = $derived(data.rows.find((r) => r.status === 'finished'));

	const columns: DataColumn<Row>[] = [
		{ id: 'number', header: 'Number', value: (r) => r.stocktakeNumber, filter: 'text', hideable: false, cellClass: 'font-mono font-medium' },
		{ id: 'location', header: 'Location', value: (r) => r.locationPath, filter: 'text', hideable: false, cellClass: 'max-w-72' },
		{
			id: 'status',
			header: 'Status',
			value: (r) => r.status,
			filter: 'select',
			options: (['open', 'finished', 'cancelled'] as StocktakeStatus[]).map((s) => ({ value: s, label: STOCKTAKE_STATUS_LABELS[s] }))
		},
		{ id: 'progress', header: 'Found', value: (r) => (r.expected ? r.found / r.expected : 0), class: 'hidden md:table-cell' },
		{ id: 'missing', header: 'Missing', value: (r) => r.missing ?? -1, class: 'hidden lg:table-cell', cellClass: 'tabular-nums' },
		{ id: 'misplaced', header: 'Misplaced', value: (r) => r.misplaced ?? -1, class: 'hidden lg:table-cell', cellClass: 'tabular-nums' },
		{ id: 'started', header: 'Started', value: (r) => new Date(r.startedAt), filter: 'date', class: 'hidden md:table-cell' },
		{ id: 'by', header: 'Started by', value: (r) => r.startedByName ?? '', filter: 'text', class: 'hidden xl:table-cell' },
		{ id: 'open', header: 'Open', srOnly: true, sortable: false, cellClass: 'text-right' }
	];
</script>

{#snippet bar(r: Row)}
	<span class="flex items-center gap-2">
		<span class="h-2 w-20 overflow-hidden rounded-full bg-muted"><span class="block h-full bg-primary" style="width: {progressPercent(r.found, r.expected)}%"></span></span>
		<span class="text-sm tabular-nums">{r.found} of {r.expected}</span>
	</span>
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'number'}<a href="/admin/stocktake/{r.id}" class="hover:underline">{r.stocktakeNumber}</a>
	{:else if id === 'location'}
		<span class="block truncate">{r.locationPath}</span>
		{#if r.name}<span class="block truncate text-xs text-muted-foreground">{r.name}</span>{/if}
	{:else if id === 'status'}<StocktakeStatusBadge status={r.status} />
	{:else if id === 'progress'}{@render bar(r)}
	{:else if id === 'missing'}{r.missing ?? ''}
	{:else if id === 'misplaced'}{r.misplaced ?? ''}
	{:else if id === 'started'}{day(r.startedAt)}
	{:else if id === 'by'}{r.startedByName ?? ''}
	{:else if id === 'open'}<Button variant="outline" size="sm" href="/admin/stocktake/{r.id}">Open</Button>
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			<li>
				<a href="/admin/stocktake/{r.id}" class="block px-4 py-3">
					<span class="flex items-center justify-between gap-2">
						<span class="font-mono font-medium">{r.stocktakeNumber}</span>
						<StocktakeStatusBadge status={r.status} />
					</span>
					<span class="block truncate">{r.locationPath}{r.name ? `: ${r.name}` : ''}</span>
					<span class="mt-1 block text-sm text-muted-foreground">{@render bar(r)}</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stocktake' }]} />
<PageHeader title="Stocktake" description="Check that the objects recorded in a location are really there, by scanning labels with a phone or ticking a list." helpTopic="stocktake">
	{#snippet actions()}
		<Button href="/admin/stocktake/new"><Plus /> New stocktake</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="stocktake">
	Start a stocktake for a location, then record each object you find: scan its label with your phone's camera or tick it on the list. Several people can
	work on one stocktake at once. When you finish, the report shows what was found, what is missing and what is in the wrong place.
</IntroBanner>

<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">In progress</p>
		<p class="text-2xl font-bold tabular-nums">{open}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Objects marked Missing</p>
		<p class="text-2xl font-bold tabular-nums {data.missing ? 'text-destructive' : ''}">
			{#if data.missing}<a href="/admin/objects?missing=1" class="hover:underline">{data.missing}</a>{:else}0{/if}
		</p>
	</div>
	<div class="col-span-2 rounded-xl border bg-card p-4 shadow-xs lg:col-span-1">
		<p class="text-sm text-muted-foreground">Last finished</p>
		<p class="truncate text-lg font-semibold">
			{#if lastFinished}<a href="/admin/stocktake/{lastFinished.id}" class="hover:underline">{lastFinished.locationPath}</a>, {day(lastFinished.finishedAt)}{:else}None yet{/if}
		</p>
	</div>
</div>

<div class="rounded-xl border bg-card shadow-xs">
	<DataTable id="stocktakes" {columns} rows={data.rows} rowKey={(r) => r.id} {cell} {mobile} noun="stocktakes">
		{#snippet empty()}
			<EmptyState title="No stocktakes yet">
				{#snippet children()}A stocktake checks one location, such as a store room or a display case, and its shelves. Start one, then scan or tick each object you find.{/snippet}
				{#snippet actions()}<Button href="/admin/stocktake/new"><Plus /> New stocktake</Button>{/snippet}
			</EmptyState>
		{/snippet}
	</DataTable>
</div>
