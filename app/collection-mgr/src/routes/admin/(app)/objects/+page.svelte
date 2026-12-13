<script lang="ts">
	import HazardIcon from '#lib/components/records/hazard-icon.svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import GroupDialog from '#lib/components/records/group-dialog.svelte';
	import MoveDialog from '#lib/components/records/move-dialog.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import LoanBadge from '#lib/components/records/loan-badge.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import VisibilityDialog from '#lib/components/records/visibility-dialog.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import { cn } from '#lib/utils.ts';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import Download from '@lucide/svelte/icons/download';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import DatabaseZap from '@lucide/svelte/icons/database-zap';
	import FileJson from '@lucide/svelte/icons/file-braces';
	import FileSpreadsheet from '@lucide/svelte/icons/file-spreadsheet';
	import Plus from '@lucide/svelte/icons/plus';
	import Upload from '@lucide/svelte/icons/upload';
	import Tag from '@lucide/svelte/icons/tag';

	let { data } = $props();
	const sel = new Selection();
	const rowIds = $derived(data.list.rows.map((r) => r.id));
	let q = $state(page.url.searchParams.get('q') ?? '');
	// Keep the search box in step when the address changes (a remembered view, Reset view, Clear filters).
	$effect(() => {
		q = page.url.searchParams.get('q') ?? '';
	});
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
		// The Record and Status columns swap when the status changes, so their filters go too.
		if (key === 'status') for (const k of ['state', 'record']) u.searchParams.delete(k);
		goto(u.pathname + u.search, { reset: false });
	}
	const incomplete = (r: (typeof data.list.rows)[number]) => !r.description || !r.objectTypeId || !r.primaryMediaId;
	type Row = (typeof data.list.rows)[number];
	const statusLabels: Record<string, string> = { received: 'Received', under_review: 'Under review', accessioned: 'Accessioned', exited: 'Exited', deleted: 'Deleted' };
	const statusChoices: Record<string, string[]> = {
		entry: ['received', 'under_review'],
		all: ['received', 'under_review', 'accessioned', 'exited']
	};
	const columns = $derived<DataColumn<Row>[]>([
		{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' },
		{ id: 'image', header: 'Image', srOnly: true, sortable: false, hideable: true, cellClass: 'w-14' },
		{ id: 'number', header: 'Number', filter: 'text', hideable: false },
		{ id: 'title', header: 'Title', filter: 'text', hideable: false, cellClass: 'max-w-80' },
		{ id: 'type', header: 'Type', filter: 'select', options: data.lookups.object_type.map((t) => ({ value: String(t.id), label: t.label })), class: 'hidden lg:table-cell' },
		{ id: 'location', header: 'Location', filter: 'select', options: data.locations.map((l) => ({ value: String(l.id), label: l.path })), class: 'hidden lg:table-cell', cellClass: 'max-w-56 truncate' },
		{
			id: 'visibility',
			header: 'Visibility',
			filter: 'select',
			options: [
				{ value: 'public', label: 'Public' },
				{ value: 'private', label: 'Private' },
				{ value: 'restricted', label: 'Restricted' }
			]
		},
		{
			id: 'hazards',
			header: 'Hazards',
			filter: 'select',
			options: [
				{ value: 'with', label: 'Any hazard' },
				{ value: 'without', label: 'No hazards' },
				...data.lookups.hazard.filter((h) => h.active).map((h) => ({ value: String(h.id), label: h.label }))
			],
			class: 'hidden md:table-cell',
			cellClass: 'w-0 text-center'
		},
		data.status === 'collection'
			? {
					id: 'record',
					header: 'Record',
					filter: 'select',
					options: [
						{ value: 'complete', label: 'Complete' },
						{ value: 'incomplete', label: 'Incomplete' }
					]
				}
			: statusChoices[data.status]
				? { id: 'status', header: 'Status', filter: 'select', param: 'state', options: statusChoices[data.status].map((v) => ({ value: v, label: statusLabels[v] })) }
				: { id: 'status', header: 'Status' }
	]);
	const titles: Record<string, string> = {
		collection: 'Every accessioned object. Open one to catalogue it: description, condition, media, location and history.',
		entry: 'Objects still in Object entry, not yet accessioned.',
		all: 'Every object, whatever its status.',
		deleted: 'Objects deleted because they were entered in error. Open one to restore it.'
	};
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all on this page" />
	{/if}
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
	{:else if id === 'image'}<Thumb mediaId={r.primaryMediaId} class="size-10" />
	{:else if id === 'number'}
		<a href="/admin/objects/{r.objectNumber}" class="hover:underline">
			{#if r.accessionNumber}<span class="block font-mono">{r.accessionNumber}</span>{/if}
			<span class="block text-xs {r.accessionNumber ? 'text-muted-foreground' : 'font-medium'}">{r.objectNumber}</span>
		</a>
	{:else if id === 'title'}
		{#if r.hazardous}<HazardIcon label="Hazardous object" class="mr-1 inline-block h-3.5 w-4 align-[-2px]" />{/if}<a href="/admin/objects/{r.objectNumber}" class="font-medium hover:underline">{r.title}</a>
		{#if r.parts}<span class="text-xs text-muted-foreground"> Assembly, {r.parts} parts</span>{/if}
		{#if r.parentId}<span class="text-xs text-muted-foreground"> Part</span>{/if}
	{:else if id === 'type'}<span class={r.objectType ? '' : 'text-muted-foreground'}>{r.objectType ?? 'Not set'}</span>
	{:else if id === 'location'}{locPath(r.locationId)}
	{:else if id === 'visibility'}<VisibilityBadge value={r.visibility} />
	{:else if id === 'hazards'}{#if r.hazardous}<HazardIcon label="Hazardous" class="h-4 w-[1.1rem]" />{:else}<span class="text-muted-foreground" aria-label="No hazards">-</span>{/if}
	{:else if id === 'record'}{#if incomplete(r)}<Badge variant="warning">Incomplete</Badge>{:else}<Badge variant="outline">Complete</Badge>{/if}
	{:else if id === 'status'}<StatusBadge status={r.status} decision={r.decision} /> <LoanBadge direction={r.loanDirection} number={r.loanNumber} />{#if r.missingAt}<Badge variant="destructive">Missing</Badge>{/if}
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			<li class="flex items-center gap-3 px-4 py-3">
				<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
				<Thumb mediaId={r.primaryMediaId} class="size-12" />
				<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
					<span class="flex items-center gap-1 truncate font-medium">{#if r.hazardous}<HazardIcon label="Hazardous object" class="h-3.5 w-4 shrink-0" />{/if}<span class="truncate">{r.title}</span></span>
					<span class="block text-sm text-muted-foreground">{r.accessionNumber ?? r.objectNumber}</span>
					<span class="mt-1 flex gap-1"><VisibilityBadge value={r.visibility} /><LoanBadge direction={r.loanDirection} number={r.loanNumber} />{#if r.missingAt}<Badge variant="destructive">Missing</Badge>{/if}{#if incomplete(r)}<Badge variant="warning">Incomplete</Badge>{/if}</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

{#snippet empty()}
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
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 3' }]} />
<PageHeader title="Objects" description={titles[data.status]} helpTopic="stage-cataloguing">
	{#snippet actions()}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" title="Download every object matching the current filters"><Download /> Export <ChevronDown /></Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-64">
				<DropdownMenu.Label class="font-normal text-muted-foreground">Every object matching the filters</DropdownMenu.Label>
				<DropdownMenu.Item>
					{#snippet child({ props })}<a {...props} href="/admin/objects/export{page.url.search}" data-sveltekit-reload><FileSpreadsheet /> Export CSV <span class="ml-auto text-xs text-muted-foreground">spreadsheet</span></a>{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Item>
					{#snippet child({ props })}<a {...props} href="/admin/objects/export/json{page.url.search}" data-sveltekit-reload><FileJson /> Export JSON <span class="ml-auto text-xs text-muted-foreground">full records</span></a>{/snippet}
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline"><Upload /> Import <ChevronDown /></Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-64">
				<DropdownMenu.Item>
					{#snippet child({ props })}<a {...props} href="/admin/import"><FileSpreadsheet /> Import CSV <span class="ml-auto text-xs text-muted-foreground">add objects</span></a>{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Item>
					{#snippet child({ props })}<a {...props} href="/admin/import/json"><FileJson /> Import JSON <span class="ml-auto text-xs text-muted-foreground">add and update</span></a>{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Item>
					{#snippet child({ props })}<a {...props} href="/admin/import/stories"><BookOpen /> Import stories <span class="ml-auto text-xs text-muted-foreground">JSON</span></a>{/snippet}
				</DropdownMenu.Item>
				{#if isAdmin}
					<DropdownMenu.Item>
						{#snippet child({ props })}<a {...props} href="/admin/import/ehive"><DatabaseZap /> Import from eHive <span class="ml-auto text-xs text-muted-foreground">CSV report</span></a>{/snippet}
					</DropdownMenu.Item>
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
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
		{#if data.counts.missing || data.filters.missing}
			<button
				class={cn('rounded-full border px-3 py-1', data.filters.missing ? 'border-destructive/40 bg-destructive/10 text-destructive' : 'hover:bg-muted')}
				aria-pressed={!!data.filters.missing}
				onclick={() => setParam('missing', data.filters.missing ? null : '1')}>Missing ({data.counts.missing})</button
			>
		{/if}
		{#if data.counts.hazardous || data.filters.hazardous}
			<button
				class={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1', data.filters.hazardous === true ? 'border-black bg-[#FFF4BF] text-black' : 'hover:bg-muted')}
				aria-pressed={data.filters.hazardous === true}
				onclick={() => setParam('hazards', data.filters.hazardous === true ? null : 'with')}><HazardIcon class="h-3.5 w-4" /> Hazardous ({data.counts.hazardous})</button
			>
		{/if}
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

	<DataTable
		id="objects"
		{columns}
		rows={data.list.rows}
		rowKey={(r) => r.id}
		{cell}
		{head}
		server={data.list}
		remember={['q', 'status', 'group', 'attention', 'missing']}
		noun="objects"
		{mobile}
		{empty}
	/>
</div>

<VisibilityDialog bind:open={visOpen} ids={sel.ids} reasons={data.lookups.restricted_reason} ondone={() => sel.clear()} />
<MoveDialog bind:open={moveOpen} ids={sel.ids} locations={data.locations} ondone={() => sel.clear()} />
<GroupDialog bind:open={groupOpen} ids={sel.ids} groups={data.groups} ondone={() => sel.clear()} />
