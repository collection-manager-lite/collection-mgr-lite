<script lang="ts">
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import MoveDialog from '#lib/components/records/move-dialog.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import { cn } from '#lib/utils.ts';

	let { data } = $props();
	const sel = new Selection();
	let find = $state('');
	let moveOpen = $state(false);
	const isAdmin = $derived(page.data.user?.role === 'admin');
	const shown = $derived(
		find.trim()
			? data.locations.filter((l) => (l.path + ' ' + l.code).toLowerCase().includes(find.trim().toLowerCase()))
			: data.locations
	);
	const rows = $derived(data.contents?.rows ?? []);
	const rowIds = $derived(rows.map((r) => r.id));
	type Row = NonNullable<typeof data.contents>['rows'][number];
	const columns: DataColumn<Row>[] = [
		{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' },
		{ id: 'number', header: 'Number', filter: 'text', hideable: false, cellClass: 'font-mono' },
		{ id: 'title', header: 'Title', filter: 'text', hideable: false }
	];
	// Keep the table's sort and page size when choosing another location.
	function locationHref(id: number) {
		const u = new URLSearchParams({ location: String(id) });
		for (const k of ['sort', 'dir', 'size']) {
			const v = page.url.searchParams.get(k);
			if (v) u.set(k, v);
		}
		return '?' + u.toString();
	}
	const fmt = (d: Date | string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all" />
	{/if}
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
	{:else if id === 'number'}{r.accessionNumber ?? r.objectNumber}
	{:else if id === 'title'}<a href="/admin/objects/{r.objectNumber}?tab=location" class="hover:underline">{r.title}</a>
	{/if}
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 4' }]} />
<PageHeader title="Locations and movement" description="Where every object is. Moving an object records the move in its history automatically." helpTopic="stage-locations">
	{#snippet actions()}
		{#if isAdmin}<Button variant="outline" href="/admin/locations">Manage locations</Button>{/if}
		<Button disabled={sel.count === 0} onclick={() => (moveOpen = true)}>Move objects{sel.count ? ` (${sel.count})` : ''}</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="movement">
	Choose a location to see what is there, tick objects and press <strong>Move objects</strong>. Only Admins can add or change locations.
</IntroBanner>

<div class="grid gap-4 lg:grid-cols-[20rem_1fr]">
	<section class="rounded-xl border bg-card p-3 shadow-xs">
		<Input type="search" bind:value={find} placeholder="Find a location or code" aria-label="Find a location" class="mb-2" />
		<ul aria-label="Locations">
			{#each shown as l (l.id)}
				<li>
					<a
						href={locationHref(l.id)}
						data-sveltekit-noscroll
						class={cn(
							'flex items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-muted',
							data.selected?.id === l.id && 'bg-accent font-medium text-accent-foreground'
						)}
						style="padding-left:{0.5 + (find ? 0 : l.depth) * 1}rem"
						aria-current={data.selected?.id === l.id ? 'true' : undefined}
					>
						<code class="rounded border px-1 text-[10px] uppercase">{l.code}</code>
						<span class="min-w-0 flex-1 truncate {l.id === data.display.intakeLocationId ? 'text-warning' : ''}">{l.name}</span>
						<span class="text-xs tabular-nums text-muted-foreground {l.id === data.display.intakeLocationId && data.totals[l.id] ? 'font-semibold text-warning' : ''}">{data.totals[l.id] ?? 0}</span>
					</a>
				</li>
			{/each}
		</ul>
		<p class="mt-2 px-2 text-xs text-muted-foreground">
			Counts include everything inside a location. Display locations can show "currently on display" on the website.
		</p>
	</section>

	<div class="grid content-start gap-4">
		<section class="rounded-xl border bg-card shadow-xs">
			{#if !data.selected}
				<p class="px-5 py-10 text-center text-sm text-muted-foreground">Choose a location on the left to see the objects there.</p>
			{:else}
				<div class="flex flex-wrap items-start justify-between gap-2 border-b px-5 py-4">
					<div>
						<p class="text-xs text-muted-foreground">{data.selected.path.split(' > ').slice(0, -1).join(' > ') || 'Top level'}</p>
						<h2 class="text-lg font-semibold">{data.selected.name} <code class="ml-1 text-xs font-normal text-muted-foreground">{data.selected.code}</code></h2>
						<p class="text-sm text-muted-foreground">
							{data.counts[data.selected.id] ?? 0} objects here, {data.totals[data.selected.id] ?? 0} including the places inside it.
							{#if data.selected.isPublicDisplay}<Badge variant="success">On public display</Badge>{/if}
						</p>
					</div>
					{#if isAdmin}<Button variant="outline" size="sm" href="/admin/locations">Edit location</Button>{/if}
				</div>
				<DataTable id="movement" {columns} {rows} rowKey={(r) => r.id} {cell} {head} server={data.contents ?? undefined} noun="objects">
					{#snippet empty()}<p class="px-5 py-6 text-sm text-muted-foreground">Nothing is stored directly in this location.</p>{/snippet}
				</DataTable>
			{/if}
		</section>

		<section class="rounded-xl border bg-card p-5 shadow-xs">
			<h2 class="mb-2 font-semibold">{data.selected ? 'Recent moves here' : 'Recent moves'}</h2>
			{#if data.moves.length === 0}
				<p class="text-sm text-muted-foreground">No moves yet.</p>
			{:else}
				<ul class="grid gap-1.5 text-sm">
					{#each data.moves as m (m.id)}
						<li>
							<a href="/admin/objects/{m.objectNumber}?tab=location" class="font-mono hover:underline">{m.accessionNumber ?? m.objectNumber}</a>
							{m.title}, {m.fromName ? `from ${m.fromName} ` : ''}to {m.toName}
							<span class="text-muted-foreground">{fmt(m.at)}, {m.firstName ?? ''} {m.lastName ?? ''}{m.reason ? `, "${m.reason}"` : ''}</span>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	</div>
</div>

<MoveDialog bind:open={moveOpen} ids={sel.ids} locations={data.locations} ondone={() => sel.clear()} />
