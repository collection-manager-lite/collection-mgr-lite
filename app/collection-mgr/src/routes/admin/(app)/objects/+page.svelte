<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import GroupDialog from '#lib/components/records/group-dialog.svelte';
	import LocationSelect from '#lib/components/records/location-select.svelte';
	import MoveDialog from '#lib/components/records/move-dialog.svelte';
	import Pager from '#lib/components/records/pager.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import VisibilityDialog from '#lib/components/records/visibility-dialog.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import { cn } from '#lib/utils.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Tag from '@lucide/svelte/icons/tag';

	let { data } = $props();
	const sel = new Selection();
	const rowIds = $derived(data.list.rows.map((r) => r.id));
	let q = $state(page.url.searchParams.get('q') ?? '');
	let moveOpen = $state(false);
	let visOpen = $state(false);
	let groupOpen = $state(false);
	const locPath = (id: number) => data.locations.find((l) => l.id === id)?.path ?? '';
	const isAdmin = $derived(page.data.user?.role === 'admin');

	function setParam(key: string, value: string | null) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		u.searchParams.delete('page');
		goto(u.pathname + u.search, { reset: false });
	}
	const incomplete = (r: (typeof data.list.rows)[number]) => !r.description || !r.objectTypeId || !r.primaryMediaId;
	const titles: Record<string, string> = {
		collection: 'Every accessioned object. Open one to catalogue it: description, condition, media, location and history.',
		entry: 'Objects still in Object entry, not yet accessioned.',
		all: 'Every object, whatever its status.',
		deleted: 'Objects deleted because they were entered in error. Open one to restore it.'
	};
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 3' }]} />
<PageHeader title="Objects" description={titles[data.status]} helpTopic="stage-cataloguing">
	{#snippet actions()}
		<Button variant="outline" href="/admin/objects/export{page.url.search}" data-sveltekit-reload title="Download every object matching the current filters">Export CSV</Button>
		<Button variant="outline" href="/admin/import">Import CSV</Button>
		<Button variant="outline" href="/admin/labels{page.url.search}" title="Print barcode labels for every object matching the current filters"><Tag /> Print labels</Button>
		<Button variant="outline" href="/admin/entry/new"><Plus /> Record a new entry</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="objects">
	Cataloguing means describing each object well: what it is, who made it, its size, condition and pictures. Use the chips to find
	records that need work.
</IntroBanner>

<div class="rounded-xl border bg-card shadow-xs">
	<div class="flex flex-wrap gap-2 border-b p-4">
		<form class="min-w-56 flex-[2]" onsubmit={(e) => (e.preventDefault(), setParam('q', q))}>
			<Input type="search" bind:value={q} placeholder="Search by number, title, maker or tag" aria-label="Search objects" />
		</form>
		<NativeSelect class="flex-1" value={data.status} onchange={(e) => setParam('status', e.currentTarget.value === 'collection' ? null : e.currentTarget.value)} aria-label="Status">
			<option value="collection">In the collection</option>
			<option value="entry">In Object entry</option>
			<option value="all">All objects</option>
			{#if isAdmin}<option value="deleted">Deleted</option>{/if}
		</NativeSelect>
		<NativeSelect class="flex-1" value={data.filters.objectTypeId ? String(data.filters.objectTypeId) : ''} onchange={(e) => setParam('type', e.currentTarget.value)} aria-label="Object type">
			<option value="">All object types</option>
			{#each data.lookups.object_type as t (t.id)}<option value={String(t.id)}>{t.label}</option>{/each}
		</NativeSelect>
		<LocationSelect
			class="flex-1"
			id="filter-location"
			name="location"
			locations={data.locations}
			value={data.filters.location ? String(data.filters.location) : ''}
			placeholder="All locations"
			onchange={(e) => setParam('location', e.currentTarget.value)}
		/>
		<NativeSelect class="flex-1" value={data.filters.visibility ?? ''} onchange={(e) => setParam('visibility', e.currentTarget.value)} aria-label="Visibility">
			<option value="">Any visibility</option>
			<option value="public">Public</option>
			<option value="private">Private</option>
			<option value="restricted">Restricted</option>
		</NativeSelect>
		{#if data.groups.length}
			<NativeSelect class="flex-1" value={data.filters.groupId ? String(data.filters.groupId) : ''} onchange={(e) => setParam('group', e.currentTarget.value)} aria-label="Collection group">
				<option value="">Any collection group</option>
				{#each data.groups as g (g.id)}<option value={String(g.id)}>{g.name}</option>{/each}
			</NativeSelect>
		{/if}
	</div>
	<div class="flex flex-wrap items-center gap-2 border-b px-4 py-3 text-sm">
		<span class="text-muted-foreground">Needs attention:</span>
		{#each [{ key: 'missing-core', label: 'Missing description or type', n: data.counts.missingCore }, { key: 'no-image', label: 'No primary image', n: data.counts.noImage }] as chip (chip.key)}
			<button
				class={cn(
					'rounded-full border px-3 py-1',
					data.attention === chip.key ? 'border-warning/40 bg-warning-bg text-warning' : 'hover:bg-muted'
				)}
				aria-pressed={data.attention === chip.key}
				onclick={() => setParam('attention', data.attention === chip.key ? null : chip.key)}>{chip.label} ({chip.n})</button
			>
		{/each}
	</div>

	{#if sel.count > 0}
		<div class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm">
			<span class="font-medium">{sel.count} selected</span>
			<Button variant="outline" size="sm" onclick={() => (visOpen = true)}>Change visibility</Button>
			<Button variant="outline" size="sm" onclick={() => (moveOpen = true)}>Move</Button>
			<Button variant="outline" size="sm" onclick={() => (groupOpen = true)}>Add to collection group</Button>
			<Button variant="outline" size="sm" onclick={() => goto(`/admin/labels?ids=${sel.ids.join(',')}&back=${encodeURIComponent(page.url.pathname + page.url.search)}`)}><Tag /> Print labels</Button>
			<Button variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
		</div>
	{/if}

	{#if data.list.rows.length === 0}
		<EmptyState title={data.counts.everything === 0 && data.status === 'collection' ? 'No objects in the collection yet' : 'Nothing matches'}>
			{#snippet children()}
				{#if data.counts.everything === 0 && data.status === 'collection'}Objects appear here once they are accessioned. Start by recording
					an entry, approve it, then accession it.{:else}Try another search, or clear the filters.{/if}
			{/snippet}
			{#snippet actions()}
				{#if data.counts.everything === 0}<Button href="/admin/entry/new"><Plus /> Record a new entry</Button>{:else}<Button variant="outline" href="?">Clear filters</Button
					>{/if}
			{/snippet}
		</EmptyState>
	{:else}
		<div class="hidden md:block">
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-10">
							<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all on this page" />
						</Table.Head>
						<Table.Head class="w-14"><span class="sr-only">Image</span></Table.Head>
						<Table.Head>Number</Table.Head>
						<Table.Head>Title</Table.Head>
						<Table.Head class="hidden lg:table-cell">Type</Table.Head>
						<Table.Head class="hidden lg:table-cell">Location</Table.Head>
						<Table.Head>Visibility</Table.Head>
						<Table.Head>{data.status === 'collection' ? 'Record' : 'Status'}</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.list.rows as r (r.id)}
						<Table.Row>
							<Table.Cell><Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" /></Table.Cell>
							<Table.Cell><Thumb mediaId={r.primaryMediaId} class="size-10" /></Table.Cell>
							<Table.Cell>
								<a href="/admin/objects/{r.objectNumber}" class="hover:underline">
									{#if r.accessionNumber}<span class="block font-mono">{r.accessionNumber}</span>{/if}
									<span class="block text-xs {r.accessionNumber ? 'text-muted-foreground' : 'font-medium'}">{r.objectNumber}</span>
								</a>
							</Table.Cell>
							<Table.Cell class="max-w-80">
								<a href="/admin/objects/{r.objectNumber}" class="font-medium hover:underline">{r.title}</a>
								{#if r.parts}<span class="text-xs text-muted-foreground"> Assembly, {r.parts} parts</span>{/if}
								{#if r.parentId}<span class="text-xs text-muted-foreground"> Part</span>{/if}
							</Table.Cell>
							<Table.Cell class="hidden lg:table-cell {r.objectType ? '' : 'text-muted-foreground'}">{r.objectType ?? 'Not set'}</Table.Cell>
							<Table.Cell class="hidden max-w-56 truncate lg:table-cell">{locPath(r.locationId)}</Table.Cell>
							<Table.Cell><VisibilityBadge value={r.visibility} /></Table.Cell>
							<Table.Cell>
								{#if data.status === 'collection'}
									{#if incomplete(r)}<Badge variant="warning">Incomplete</Badge>{:else}<Badge variant="outline">Complete</Badge>{/if}
								{:else}<StatusBadge status={r.status} decision={r.decision} />{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		</div>
		<ul class="divide-y md:hidden">
			{#each data.list.rows as r (r.id)}
				<li class="flex items-center gap-3 px-4 py-3">
					<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
					<Thumb mediaId={r.primaryMediaId} class="size-12" />
					<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
						<span class="block truncate font-medium">{r.title}</span>
						<span class="block text-sm text-muted-foreground">{r.accessionNumber ?? r.objectNumber}</span>
						<span class="mt-1 flex gap-1"><VisibilityBadge value={r.visibility} />{#if incomplete(r)}<Badge variant="warning">Incomplete</Badge>{/if}</span>
					</a>
				</li>
			{/each}
		</ul>
		<Pager page={data.list.page} pages={data.list.pages} total={data.list.total} pageSize={data.list.pageSize} />
	{/if}
</div>

<VisibilityDialog bind:open={visOpen} ids={sel.ids} reasons={data.lookups.restricted_reason} ondone={() => sel.clear()} />
<MoveDialog bind:open={moveOpen} ids={sel.ids} locations={data.locations} ondone={() => sel.clear()} />
<GroupDialog bind:open={groupOpen} ids={sel.ids} groups={data.groups} ondone={() => sel.clear()} />
