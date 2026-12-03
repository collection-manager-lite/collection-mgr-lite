<script lang="ts">
	import { goto } from '$app/navigation';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { formatDate, formatDay } from '#lib/format.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import Info from '@lucide/svelte/icons/info';

	let { data } = $props();
	const sel = new Selection();
	const rowIds = $derived(data.list.rows.map((r) => r.id));
	const emptyText: Record<string, string> = {
		decision: 'Nothing is waiting for a decision. Objects you mark Under review in Object entry show here.',
		approved: 'No approved objects are waiting for a number. Approve objects in Object entry, then accession them here.',
		recent: 'Nothing has been accessioned yet.',
		declined: 'No declined objects. Declined objects wait here, and on the Exits page, until they are returned to their owner.'
	};
	type Row = (typeof data.list.rows)[number];
	const dateCol = $derived(
		data.tab === 'recent' ? { id: 'accessioned', header: 'Accessioned' } : data.tab === 'decision' ? { id: 'received', header: 'Received' } : { id: 'decided', header: 'Decided' }
	);
	const columns = $derived<DataColumn<Row>[]>([
		...(data.tab === 'approved' ? [{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' }] : []),
		{ id: 'number', header: data.tab === 'recent' ? 'Accession number' : 'Object number', filter: 'text', hideable: false, cellClass: 'font-medium' },
		{ id: 'title', header: 'Title', filter: 'text', hideable: false, cellClass: 'max-w-72 truncate' },
		{ id: 'party', header: 'From', filter: 'text', class: 'hidden md:table-cell', cellClass: 'max-w-48 truncate' },
		{ ...dateCol, filter: 'date', class: 'hidden md:table-cell' },
		...(data.tab === 'approved'
			? [
					{ id: 'proposed', header: 'Proposed number', sortable: false, cellClass: 'font-mono' },
					{ id: 'parts', header: 'Parts', class: 'hidden md:table-cell' }
				]
			: [{ id: 'status', header: 'Status' }]),
		{ id: 'open', header: 'Open', srOnly: true, cellClass: 'text-right' }
	]);
	function accessionSelected(together: boolean) {
		goto(`/admin/accessioning/accession?ids=${sel.ids.join(',')}${together ? '&together=1' : ''}`);
	}
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all" />
	{/if}
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
	{:else if id === 'number'}
		{#if data.tab === 'recent'}<span class="font-mono">{r.accessionNumber}</span><br /><span class="text-xs text-muted-foreground">{r.objectNumber}</span>{:else}{r.objectNumber}{/if}
	{:else if id === 'title'}{r.title}
	{:else if id === 'party'}{r.partyName ?? 'Not recorded'}
	{:else if id === 'accessioned'}{r.accessionedAt ? formatDate(r.accessionedAt, data.display.dateFormat, data.display.timeZone) : ''}
	{:else if id === 'received'}{formatDay(r.entryDate, data.display.dateFormat)}
	{:else if id === 'decided'}{r.decisionAt ? formatDate(r.decisionAt, data.display.dateFormat, data.display.timeZone) : ''}
	{:else if id === 'proposed'}{data.proposals[r.id]?.number ?? 'Part of another object'}
	{:else if id === 'parts'}{r.parts || 'None'}
	{:else if id === 'status'}<StatusBadge status={r.status} decision={r.decision} />
	{:else if id === 'open'}<Button variant="outline" size="sm" href="/admin/objects/{r.objectNumber}">Open</Button>
	{/if}
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 2' }]} />
<PageHeader
	title="Acquisition and accessioning"
	description="Decide whether to keep each object. Accepted objects get an accession number and join the collection."
	helpTopic="stage-accessioning"
>
	{#snippet actions()}
		{#if data.tab === 'approved'}
			<Button disabled={sel.count === 0} onclick={() => accessionSelected(false)}>Accession selected ({sel.count})</Button>
		{/if}
	{/snippet}
</PageHeader>

<IntroBanner id="accessioning">
	Accessioning formally adds an object to the collection. Approve objects in Object entry first, then give them accession numbers here.
</IntroBanner>

<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Awaiting a decision</p>
		<p class="text-2xl font-bold tabular-nums">{data.counts.decision}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Approved, needs a number</p>
		<p class="text-2xl font-bold tabular-nums {data.counts.approved ? 'text-warning' : ''}">{data.counts.approved}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Accessioned in {data.year}</p>
		<p class="text-2xl font-bold tabular-nums">{data.counts.accessionedYear}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Next accession number</p>
		<p class="font-mono text-2xl font-bold">{data.nextNumber}</p>
	</div>
</div>

<div class="rounded-xl border bg-card shadow-xs">
	<div class="border-b px-4 pt-3">
		<LinkTabs
			value={data.tab}
			items={[
				{ value: 'decision', label: `Awaiting decision (${data.counts.decision})` },
				{ value: 'approved', label: `Approved, needs a number (${data.counts.approved})` },
				{ value: 'recent', label: 'Accessioned recently' },
				{ value: 'declined', label: `Declined (${data.counts.declined})` }
			]}
		/>
	</div>

	{#if data.tab === 'approved' && sel.count > 1}
		<div class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm">
			<span class="font-medium">{sel.count} selected</span>
			<Button variant="outline" size="sm" onclick={() => accessionSelected(false)}>Accession separately</Button>
			<Button variant="outline" size="sm" onclick={() => accessionSelected(true)}>Accession as one acquisition</Button>
			<span class="text-muted-foreground">One acquisition shares a number: 2026.4.1, 2026.4.2 and so on.</span>
		</div>
	{/if}

	<DataTable id="accessioning-{data.tab}" {columns} rows={data.list.rows} rowKey={(r) => r.id} {cell} {head} server={data.list} noun="objects">
		{#snippet empty()}<EmptyState title="Nothing here">{#snippet children()}{emptyText[data.tab]}{/snippet}</EmptyState>{/snippet}
	</DataTable>
	{#if data.list.rows.length && data.tab === 'approved'}
			<p class="flex items-center gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
				<Info class="size-4 shrink-0" /> Numbers are proposed in order and only become permanent when you press Accession. Only an Admin
				can change an accession number afterwards.
			</p>
	{/if}
</div>
