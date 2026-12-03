<script lang="ts">
	import { enhance } from '$app/forms';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import ExitDialog from '#lib/components/records/exit-dialog.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import Pager from '#lib/components/records/pager.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDate, formatDay, todayIn } from '#lib/format.ts';
	import { Selection } from '#lib/selection.svelte.ts';

	let { data } = $props();
	const sel = new Selection();
	const rowIds = $derived(data.list.rows.map((r) => r.id));
	let startOpen = $state(false);
	let busy = $state(false);
	const today = $derived(todayIn(data.display.timeZone));
	const selectable = $derived(data.tab !== 'done');
	const empty: Record<string, string> = {
		progress: 'No exits in progress. Start an exit from an object\'s record (More actions, Start exit), or return declined objects from the Declined tab.',
		declined: 'No declined objects are waiting to be returned.',
		done: 'No objects have left the collection yet.'
	};
	$effect(() => {
		void data.tab;
		sel.clear();
	});
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 6' }]} />
<PageHeader title="Object exit" description="Objects leaving the collection: returned, transferred, disposed of or lent out. Records are kept, read only." helpTopic="stage-exit">
	{#snippet actions()}
		{#if data.tab === 'declined'}
			<Button disabled={sel.count === 0} onclick={() => (startOpen = true)}>Start return ({sel.count})</Button>
		{:else if data.tab === 'progress'}
			<form method="POST" action="?/completeExit" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => sel.clear() })}>
				{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
				<Button type="submit" disabled={sel.count === 0 || busy}>Complete exit ({sel.count})</Button>
			</form>
		{/if}
	{/snippet}
</PageHeader>

<IntroBanner id="exits">
	An exit has two steps. Start it to record why the object is leaving and where it is going, then complete it once it has actually gone.
</IntroBanner>

<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Exits in progress</p>
		<p class="text-2xl font-bold tabular-nums">{data.counts.progress}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Past their leaving date</p>
		<p class="text-2xl font-bold tabular-nums {data.counts.overdue ? 'text-warning' : ''}">{data.counts.overdue}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Declined, to return</p>
		<p class="text-2xl font-bold tabular-nums {data.counts.declined ? 'text-warning' : ''}">{data.counts.declined}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Exited in {data.year}</p>
		<p class="text-2xl font-bold tabular-nums">{data.counts.exitedYear}</p>
	</div>
</div>

<div class="rounded-xl border bg-card shadow-xs">
	<div class="border-b px-4 pt-3">
		<LinkTabs
			value={data.tab}
			items={[
				{ value: 'progress', label: `In progress (${data.counts.progress})` },
				{ value: 'declined', label: `Declined, to return (${data.counts.declined})` },
				{ value: 'done', label: `Exited (${data.counts.exited})` }
			]}
		/>
	</div>
	{#if data.list.rows.length === 0}
		<EmptyState title="Nothing here">{#snippet children()}{empty[data.tab]}{/snippet}</EmptyState>
	{:else}
		<Table.Root>
			<Table.Header>
				<Table.Row>
					{#if selectable}
						<Table.Head class="w-10">
							<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all" />
						</Table.Head>
					{/if}
					<Table.Head>Number</Table.Head>
					<Table.Head>Title</Table.Head>
					{#if data.tab === 'declined'}
						<Table.Head class="hidden md:table-cell">Owner</Table.Head>
						<Table.Head class="hidden md:table-cell">Declined</Table.Head>
					{:else}
						<Table.Head>Reason</Table.Head>
						<Table.Head class="hidden md:table-cell">Going to</Table.Head>
						<Table.Head class="hidden md:table-cell">{data.tab === 'done' ? 'Left' : 'Leaving'}</Table.Head>
					{/if}
					<Table.Head><span class="sr-only">Open</span></Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.list.rows as r (r.id)}
					<Table.Row>
						{#if selectable}
							<Table.Cell><Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" /></Table.Cell>
						{/if}
						<Table.Cell class="font-medium">
							{#if r.accessionNumber}<span class="font-mono">{r.accessionNumber}</span><br /><span class="text-xs text-muted-foreground">{r.objectNumber}</span>{:else}{r.objectNumber}{/if}
						</Table.Cell>
						<Table.Cell class="max-w-72 truncate">{r.title}{#if r.parentId}<span class="text-xs text-muted-foreground"> (part)</span>{/if}</Table.Cell>
						{#if data.tab === 'declined'}
							<Table.Cell class="hidden md:table-cell">{r.entryPartyName ?? 'Not recorded'}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">{r.decisionAt ? formatDate(r.decisionAt, data.display.dateFormat, data.display.timeZone) : ''}</Table.Cell>
						{:else}
							<Table.Cell>{r.reason ?? ''}</Table.Cell>
							<Table.Cell class="hidden max-w-48 truncate md:table-cell">{r.partyName ?? 'Not recorded'}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">
								{#if r.exitDate}{formatDay(r.exitDate, data.display.dateFormat)}{:else if r.exitedAt}{formatDate(r.exitedAt, data.display.dateFormat, data.display.timeZone)}{:else}Not set{/if}
								{#if data.tab === 'progress' && r.exitDate && r.exitDate < today}<Badge variant="warning">Overdue</Badge>{/if}
							</Table.Cell>
						{/if}
						<Table.Cell class="text-right"><Button variant="outline" size="sm" href="/admin/objects/{r.objectNumber}">Open</Button></Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
		<Pager page={data.list.page} pages={data.list.pages} total={data.list.total} pageSize={data.list.pageSize} />
	{/if}
</div>

<ExitDialog bind:open={startOpen} ids={sel.ids} reasons={data.reasons} defaultReasonId={data.returnId} ondone={() => sel.clear()} />
