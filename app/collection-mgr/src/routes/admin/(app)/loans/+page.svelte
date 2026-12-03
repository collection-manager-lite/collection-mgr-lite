<script lang="ts">
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import LoanStatusBadge from '#lib/components/records/loan-status-badge.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { formatDay } from '#lib/format.ts';
	import { LOAN_STATUS_ORDER, loanStatusText, partyRole } from '#lib/loans.ts';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	const d = $derived(data.direction);
	const c = $derived(data.list.counts);
	type Row = (typeof data.list.rows)[number];
	const day = (v: string | null) => (v ? formatDay(v, data.display.dateFormat) : '');

	const columns = $derived<DataColumn<Row>[]>([
		{ id: 'number', header: 'Number', value: (r) => r.loanNumber, filter: 'text', hideable: false, cellClass: 'font-mono font-medium' },
		{ id: 'party', header: partyRole(d), value: (r) => r.partyName, filter: 'text', hideable: false, cellClass: 'max-w-56 truncate' },
		{ id: 'purpose', header: 'Purpose', value: (r) => r.purpose ?? '', filter: 'text', class: 'hidden lg:table-cell', cellClass: 'max-w-64 truncate' },
		{
			id: 'status',
			header: 'Status',
			value: (r) => r.status,
			filter: 'select',
			options: LOAN_STATUS_ORDER.map((s) => ({ value: s, label: loanStatusText(d, s) }))
		},
		{ id: 'objects', header: 'Objects', value: (r) => r.objects, class: 'hidden md:table-cell', cellClass: 'tabular-nums' },
		{ id: 'start', header: d === 'out' ? 'Goes out' : 'Arrives', value: (r) => r.startDate ?? '', filter: 'date', class: 'hidden md:table-cell' },
		{ id: 'due', header: 'Due back', value: (r) => r.dueDate ?? '', filter: 'date' },
		{ id: 'open', header: 'Open', srOnly: true, sortable: false, cellClass: 'text-right' }
	]);
</script>

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'number'}<a href="/admin/loans/{r.id}" class="hover:underline">{r.loanNumber}</a>
	{:else if id === 'party'}{r.partyName}
	{:else if id === 'purpose'}{r.purpose ?? ''}
	{:else if id === 'status'}<LoanStatusBadge direction={r.direction} status={r.status} />
	{:else if id === 'objects'}{r.objects}
	{:else if id === 'start'}{day(r.startDate)}
	{:else if id === 'due'}
		{day(r.dueDate)}
		{#if r.due === 'overdue'}<Badge variant="destructive">Overdue</Badge>{:else if r.due === 'soon'}<Badge variant="warning">Due soon</Badge>{/if}
	{:else if id === 'open'}<Button variant="outline" size="sm" href="/admin/loans/{r.id}">Open</Button>
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			<li>
				<a href="/admin/loans/{r.id}" class="block px-4 py-3">
					<span class="flex items-center justify-between gap-2">
						<span class="font-mono font-medium">{r.loanNumber}</span>
						<LoanStatusBadge direction={r.direction} status={r.status} />
					</span>
					<span class="block truncate">{r.partyName}{r.purpose ? `: ${r.purpose}` : ''}</span>
					<span class="flex items-center gap-2 text-sm text-muted-foreground">
						{r.objects} object{r.objects === 1 ? '' : 's'}{r.dueDate ? `, due back ${day(r.dueDate)}` : ''}
						{#if r.due === 'overdue'}<Badge variant="destructive">Overdue</Badge>{:else if r.due === 'soon'}<Badge variant="warning">Due soon</Badge>{/if}
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Loans' }]} />
<PageHeader title="Loans" description="Objects you lend to other organisations and objects you borrow, from first request to final paperwork." helpTopic="loans">
	{#snippet actions()}
		<Button variant="outline" href="/admin/loans/new?direction={d === 'out' ? 'in' : 'out'}"><Plus /> {d === 'out' ? 'New loan in' : 'New loan out'}</Button>
		<Button href="/admin/loans/new?direction={d}"><Plus /> {d === 'out' ? 'New loan out' : 'New loan in'}</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="loans">
	A loan out lends your objects to a borrower; a loan in records objects you borrow. Move a loan along with one button at each step. Objects lent out
	go to the On loan location and come back to where they were when the loan is returned.
</IntroBanner>

<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">{d === 'out' ? 'Out now' : 'In now'}</p>
		<p class="text-2xl font-bold tabular-nums">{c.active}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Requested or agreed</p>
		<p class="text-2xl font-bold tabular-nums">{c.open}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Due back within {data.list.dueSoonDays} days</p>
		<p class="text-2xl font-bold tabular-nums {c.soon ? 'text-warning' : ''}">{c.soon}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Overdue</p>
		<p class="text-2xl font-bold tabular-nums {c.overdue ? 'text-destructive' : ''}">{c.overdue}</p>
	</div>
</div>

<div class="rounded-xl border bg-card shadow-xs">
	<div class="border-b px-4 pt-3">
		<LinkTabs
			value={d}
			param="tab"
			items={[
				{ value: 'out', label: `Loans out (${data.totals.out})` },
				{ value: 'in', label: `Loans in (${data.totals.in})` }
			]}
		/>
	</div>
	<DataTable id="loans-{d}" {columns} rows={data.list.rows} rowKey={(r) => r.id} {cell} {mobile} noun="loans">
		{#snippet empty()}
			<EmptyState title={d === 'out' ? 'No loans out yet' : 'No loans in yet'}>
				{#snippet children()}{d === 'out'
						? 'When another museum or gallery asks to borrow your objects, start a loan out to track the objects, dates and paperwork.'
						: 'When you borrow objects for an exhibition or research, start a loan in to record them and when they go back.'}{/snippet}
				{#snippet actions()}<Button href="/admin/loans/new?direction={d}"><Plus /> {d === 'out' ? 'New loan out' : 'New loan in'}</Button>{/snippet}
			</EmptyState>
		{/snippet}
	</DataTable>
</div>
