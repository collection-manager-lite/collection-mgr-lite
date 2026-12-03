<script lang="ts">
	import { goto } from '$app/navigation';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import Pager from '#lib/components/records/pager.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { formatDate, formatDay } from '#lib/format.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import Info from '@lucide/svelte/icons/info';

	let { data } = $props();
	const sel = new Selection();
	const rowIds = $derived(data.list.rows.map((r) => r.id));
	const empty: Record<string, string> = {
		decision: 'Nothing is waiting for a decision. Objects you mark Under review in Object entry show here.',
		approved: 'No approved objects are waiting for a number. Approve objects in Object entry, then accession them here.',
		recent: 'Nothing has been accessioned yet.',
		declined: 'No declined objects. Declined objects wait here, and on the Exits page, until they are returned to their owner.'
	};
	function accessionSelected(together: boolean) {
		goto(`/admin/accessioning/accession?ids=${sel.ids.join(',')}${together ? '&together=1' : ''}`);
	}
</script>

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

	{#if data.list.rows.length === 0}
		<EmptyState title="Nothing here">{#snippet children()}{empty[data.tab]}{/snippet}</EmptyState>
	{:else}
		<Table.Root>
			<Table.Header>
				<Table.Row>
					{#if data.tab === 'approved'}
						<Table.Head class="w-10">
							<Checkbox
								checked={sel.allOn(rowIds)}
								indeterminate={sel.someOn(rowIds)}
								onCheckedChange={(v) => sel.setAll(rowIds, !!v)}
								aria-label="Select all"
							/>
						</Table.Head>
					{/if}
					<Table.Head>{data.tab === 'recent' ? 'Accession number' : 'Object number'}</Table.Head>
					<Table.Head>Title</Table.Head>
					<Table.Head class="hidden md:table-cell">From</Table.Head>
					<Table.Head class="hidden md:table-cell">{data.tab === 'recent' ? 'Accessioned' : data.tab === 'decision' ? 'Received' : 'Decided'}</Table.Head>
					{#if data.tab === 'approved'}
						<Table.Head>Proposed number</Table.Head>
						<Table.Head class="hidden md:table-cell">Parts</Table.Head>
					{:else}
						<Table.Head>Status</Table.Head>
					{/if}
					<Table.Head><span class="sr-only">Open</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.list.rows as r (r.id)}
					<Table.Row>
						{#if data.tab === 'approved'}
							<Table.Cell><Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" /></Table.Cell>
						{/if}
						<Table.Cell class="font-medium">
							{#if data.tab === 'recent'}<span class="font-mono">{r.accessionNumber}</span><br /><span class="text-xs text-muted-foreground">{r.objectNumber}</span
								>{:else}{r.objectNumber}{/if}
						</Table.Cell>
						<Table.Cell class="max-w-72 truncate">{r.title}</Table.Cell>
						<Table.Cell class="hidden max-w-48 truncate md:table-cell">{r.partyName ?? 'Not recorded'}</Table.Cell>
						<Table.Cell class="hidden md:table-cell">
							{#if data.tab === 'recent' && r.accessionedAt}{formatDate(r.accessionedAt, data.display.dateFormat, data.display.timeZone)}
							{:else if data.tab === 'decision'}{formatDay(r.entryDate, data.display.dateFormat)}
							{:else if r.decisionAt}{formatDate(r.decisionAt, data.display.dateFormat, data.display.timeZone)}{/if}
						</Table.Cell>
						{#if data.tab === 'approved'}
							<Table.Cell class="font-mono">{data.proposals[r.id]?.number ?? 'Part of another object'}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">{r.parts || 'None'}</Table.Cell>
						{:else}
							<Table.Cell><StatusBadge status={r.status} decision={r.decision} /></Table.Cell>
						{/if}
						<Table.Cell class="text-right"><Button variant="outline" size="sm" href="/admin/objects/{r.objectNumber}">Open</Button></Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
		{#if data.tab === 'approved'}
			<p class="flex items-center gap-2 border-t px-4 py-3 text-sm text-muted-foreground">
				<Info class="size-4 shrink-0" /> Numbers are proposed in order and only become permanent when you press Accession. Only an Admin
				can change an accession number afterwards.
			</p>
		{/if}
		<Pager page={data.list.page} pages={data.list.pages} total={data.list.total} pageSize={data.list.pageSize} />
	{/if}
</div>
