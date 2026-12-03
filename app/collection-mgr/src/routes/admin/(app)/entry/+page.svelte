<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import DecisionDialog from '#lib/components/records/decision-dialog.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { daysSince, formatDay } from '#lib/format.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import Clock from '@lucide/svelte/icons/clock';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	const sel = new Selection();
	let deciding = $state<number[]>([]);
	let decideOpen = $state(false);
	const rowIds = $derived(data.list.rows.map((r) => r.id));

	let q = $state(page.url.searchParams.get('q') ?? '');
	$effect(() => {
		q = page.url.searchParams.get('q') ?? '';
	});
	type Row = (typeof data.list.rows)[number];
	const columns: DataColumn<Row>[] = [
		{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' },
		{ id: 'number', header: 'Object number', filter: 'text', hideable: false, cellClass: 'font-medium' },
		{ id: 'title', header: 'Title', filter: 'text', hideable: false, cellClass: 'max-w-72 truncate' },
		{ id: 'party', header: 'From', filter: 'text', cellClass: 'max-w-48 truncate' },
		{ id: 'received', header: 'Received', filter: 'date' },
		{ id: 'status', header: 'Status' },
		{ id: 'waiting', header: 'Waiting' },
		{ id: 'actions', header: 'Actions', srOnly: true, cellClass: 'text-right' }
	];
	function setParam(key: string, value: string) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		u.searchParams.delete('page');
		goto(u.pathname + u.search, { reset: false });
	}
	const hasColumnFilter = $derived(['number', 'title', 'party'].some((k) => page.url.searchParams.get(k)));
	function decideOn(idsToDecide: number[]) {
		deciding = idsToDecide;
		decideOpen = true;
	}
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all on this page" />
	{/if}
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
	{:else if id === 'number'}<a href="/admin/objects/{r.objectNumber}" class="hover:underline">{r.objectNumber}</a>
	{:else if id === 'title'}<a href="/admin/objects/{r.objectNumber}" class="hover:underline">{r.title}</a>
	{:else if id === 'party'}{r.partyName ?? 'Not recorded'}
	{:else if id === 'received'}{formatDay(r.entryDate, data.display.dateFormat)}
	{:else if id === 'status'}<StatusBadge status={r.status} decision={r.decision} />
	{:else if id === 'waiting'}
		{@const days = daysSince(r.entryDate, data.display.timeZone)}
		<span class={days !== null && days > data.display.waitingDays ? 'font-semibold text-warning' : ''}>{days === null ? '' : days === 1 ? '1 day' : `${days} days`}</span>
	{:else if id === 'actions'}
		{#if r.status === 'received'}
			<form method="POST" action="?/review" use:enhance={withToast()}>
				<input type="hidden" name="ids" value={r.id} />
				<Button type="submit" variant="outline" size="sm">Start review</Button>
			</form>
		{:else}
			<Button variant="outline" size="sm" onclick={() => decideOn([r.id])}>Decide</Button>
		{/if}
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			{@const days = daysSince(r.entryDate, data.display.timeZone)}
			<li class="flex items-start gap-3 px-4 py-3">
				<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" class="mt-1" />
				<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
					<span class="block truncate font-medium">{r.title}</span>
					<span class="block text-sm text-muted-foreground">{r.objectNumber}, from {r.partyName ?? 'not recorded'}</span>
					<span class="mt-1 flex items-center gap-2 text-sm">
						<StatusBadge status={r.status} decision={r.decision} />
						<span class={days !== null && days > data.display.waitingDays ? 'font-semibold text-warning' : 'text-muted-foreground'}>{days} days</span>
					</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet empty()}
	<EmptyState title={data.q || data.waitingOnly || hasColumnFilter ? 'Nothing matches' : 'Nothing is waiting'}>
		{#snippet children()}
			{#if data.q || data.waitingOnly || hasColumnFilter}Try another search, or clear the filters.{:else}When something arrives, record it here. It gets an object
				number and waits until you decide whether to keep it.{/if}
		{/snippet}
		{#snippet actions()}
			<Button href="/admin/entry/new"><Plus /> Record a new entry</Button>
		{/snippet}
	</EmptyState>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 1' }]} />
<PageHeader title="Object entry" description="New arrivals wait here until you accept them into the collection or return them." helpTopic="stage-object-entry">
	{#snippet actions()}
		<Button variant="outline" href="/admin/import">Import CSV</Button>
		<Button href="/admin/entry/new"><Plus /> Record a new entry</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="entry">
	Record everything that comes through the door here, even if you are not sure you will keep it. Each object gets a permanent object
	number straight away.
</IntroBanner>

{#if data.counts.waiting > 0}
	<Alert variant="warning" class="mb-4">
		<Clock />
		<p>
			<strong>{data.counts.waiting} {data.counts.waiting === 1 ? 'entry has' : 'entries have'} waited more than {data.display.waitingDays} days.</strong>
			Review them or contact the owner.
			{#if data.waitingOnly}
				<a href="?" class="underline">Show all</a>
			{:else}
				<a href="?waiting=1" class="underline">Show only these</a>
			{/if}
		</p>
	</Alert>
{/if}

<div class="rounded-xl border bg-card shadow-xs">
	<div class="border-b px-4 pt-3">
		<LinkTabs
			value={data.tab}
			items={[
				{ value: 'all', label: `All waiting (${data.counts.all})` },
				{ value: 'received', label: `Received (${data.counts.received})` },
				{ value: 'review', label: `Under review (${data.counts.review})` }
			]}
		/>
	</div>
	<div class="flex flex-wrap gap-2 border-b p-4">
		<form class="min-w-48 flex-1" onsubmit={(e) => (e.preventDefault(), setParam('q', q))}>
			<Input type="search" bind:value={q} placeholder="Search by number, title or owner" aria-label="Search" />
		</form>
	</div>

	{#if sel.count > 0}
		<div class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm">
			<span class="font-medium">{sel.count} selected</span>
			<form method="POST" action="?/review" use:enhance={withToast({ onSuccess: () => sel.clear() })}>
				{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
				<Button type="submit" variant="outline" size="sm">Start review</Button>
			</form>
			<Button variant="outline" size="sm" onclick={() => decideOn(sel.ids)}>Approve or decline</Button>
			<Button variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
		</div>
	{/if}

	<DataTable id="entry" {columns} rows={data.list.rows} rowKey={(r) => r.id} {cell} {head} server={data.list} remember={['q']} noun="entries" {mobile} {empty} />
</div>

<DecisionDialog bind:open={decideOpen} ids={deciding} ondone={() => sel.clear()} />
