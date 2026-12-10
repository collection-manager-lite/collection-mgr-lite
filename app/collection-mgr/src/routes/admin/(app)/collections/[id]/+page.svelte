<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import AddObjectsDialog from '#lib/components/records/add-objects-dialog.svelte';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import UserFieldInputs from '#lib/components/user-fields/user-field-inputs.svelte';
	import { fieldsInSection } from '#lib/user-fields.ts';

	let { data } = $props();
	const g = $derived(data.group);
	type Row = (typeof data.members.rows)[number];
	const sel = new Selection();
	const rowIds = $derived(data.members.rows.map((r) => r.id));
	let addOpen = $state(false);
	let busy = $state(false);
	let removing = $state(false);
	const hint = 'text-xs text-muted-foreground';
	const uf = (section: string) => fieldsInSection(data.userFields, 'collection', section);
	const statusLabels: Record<string, string> = { received: 'Received', under_review: 'Under review', accessioned: 'Accessioned', exited: 'Exited' };

	const columns: DataColumn<Row>[] = [
		{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' },
		{ id: 'image', header: 'Image', srOnly: true, sortable: false, hideable: true, cellClass: 'w-14' },
		{ id: 'number', header: 'Number', value: (r) => r.accessionSortKey ?? r.objectNumber, filter: 'text', hideable: false },
		{ id: 'title', header: 'Title', value: (r) => r.title, filter: 'text', hideable: false, cellClass: 'max-w-80' },
		{
			id: 'status',
			header: 'Status',
			value: (r) => r.status,
			filter: 'select',
			options: Object.entries(statusLabels).map(([value, label]) => ({ value, label })),
			class: 'hidden md:table-cell'
		},
		{
			id: 'visibility',
			header: 'Visibility',
			value: (r) => r.visibility,
			filter: 'select',
			options: [
				{ value: 'public', label: 'Public' },
				{ value: 'private', label: 'Private' },
				{ value: 'restricted', label: 'Restricted' }
			]
		}
	];
	// Drop selections for objects that have left this page (removed, filtered out or another page).
	$effect(() => {
		const keep = new Set(rowIds);
		if (sel.ids.some((id) => !keep.has(id))) sel.ids = sel.ids.filter((id) => keep.has(id));
	});
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all" />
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
		<a href="/admin/objects/{r.objectNumber}" class="font-medium hover:underline">{r.title}</a>
		{#if r.parts}<span class="text-xs text-muted-foreground"> Assembly, {r.parts} parts</span>{/if}
		{#if r.parentId}<span class="text-xs text-muted-foreground"> Part</span>{/if}
	{:else if id === 'status'}<StatusBadge status={r.status} decision={r.decision} />
	{:else if id === 'visibility'}<VisibilityBadge value={r.visibility} />
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			<li class="flex items-center gap-3 px-4 py-3">
				<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
				<Thumb mediaId={r.primaryMediaId} class="size-12" />
				<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
					<span class="block truncate font-medium">{r.title}</span>
					<span class="block text-sm text-muted-foreground">{r.accessionNumber ?? r.objectNumber}</span>
					<span class="mt-1 flex gap-1"><VisibilityBadge value={r.visibility} /></span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/collections', label: 'Collections' }, { label: g.name }]} />
<PageHeader title={g.name} description="Edit the collection's details and choose which objects belong to it." helpTopic="collections">
	{#snippet actions()}
		{#if !g.active}<Badge variant="outline">Retired</Badge>{/if}
	{/snippet}
</PageHeader>

<div class="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start">
	<section class="rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Details</h2>
		<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="mt-4 grid gap-4">
			<div class="grid gap-2"><Label for="g-name">Name</Label><Input id="g-name" name="name" value={g.name} required /></div>
			<div class="grid gap-2"><Label for="g-desc">Description</Label><Textarea id="g-desc" name="description" value={g.description ?? ''} rows={3} /></div>
			<div class="grid gap-2">
				<Label for="g-src">Came from</Label>
				<Input id="g-src" name="sourceName" value={g.sourceName ?? ''} placeholder="Donor, vendor or previous owner" />
			</div>
			<div class="grid gap-2">
				<Label for="g-ref">Acquisition reference</Label>
				<Input id="g-ref" name="acquisitionReference" value={g.acquisitionReference ?? ''} placeholder="For example: 2026.3" />
			</div>
			<div class="grid gap-2">
				<Label for="g-vis">Visibility</Label>
				<NativeSelect class="w-full" id="g-vis" name="visibility" value={g.visibility}>
					<option value="public">Public (can have its own page on the website)</option>
					<option value="private">Private (staff only)</option>
				</NativeSelect>
			</div>
			<UserFieldInputs fields={uf('details')} values={g.userFields} dates={data.dates} columns={1} />
			{#if uf('more').length}
				<h3 class="border-t pt-4 font-semibold">More fields</h3>
				<UserFieldInputs fields={uf('more')} values={g.userFields} dates={data.dates} columns={1} />
			{/if}
			<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
				<Button type="submit" variant="ghost" formaction={g.active ? '?/retire' : '?/restore'} class={g.active ? 'text-destructive' : ''}>{g.active ? 'Retire' : 'Restore'}</Button>
				<Button type="submit" disabled={busy}>Save</Button>
			</div>
		</form>
	</section>

	<section class="rounded-xl border bg-card shadow-xs">
		<div class="flex flex-wrap items-center justify-between gap-2 border-b p-4">
			<div>
				<h2 class="text-lg font-semibold">Objects in this collection</h2>
				<p class={hint}>An object can be in one collection. Parts go with their whole. Removing an object only takes it out of the collection; the object itself is kept.</p>
			</div>
			<Button onclick={() => (addOpen = true)} disabled={!g.active} title={g.active ? undefined : 'Restore the collection before adding objects'}><Plus /> Add objects</Button>
		</div>

		{#if sel.count > 0}
			<form
				method="POST"
				action="?/remove"
				use:enhance={withToast({ setBusy: (b) => (removing = b), onSuccess: () => sel.clear() })}
				class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm"
			>
				{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
				<span class="font-medium">{sel.count} selected</span>
				<Button type="submit" variant="outline" size="sm" disabled={removing}>Remove from collection</Button>
				<Button type="button" variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
			</form>
		{/if}

		<DataTable id="collection-members" {columns} rows={data.members.rows} rowKey={(r) => r.id} {cell} {head} {mobile} server={data.members} noun="objects">
			{#snippet empty()}
				<EmptyState title="No objects in this collection yet">
					{#snippet children()}Add the objects that belong together, such as everything in one donation. You can search by number or title
						and add several at once.{/snippet}
					{#snippet actions()}{#if g.active}<Button onclick={() => (addOpen = true)}><Plus /> Add objects</Button>{/if}{/snippet}
				</EmptyState>
			{/snippet}
		</DataTable>
	</section>
</div>

<AddObjectsDialog bind:open={addOpen} groupId={g.id} groupName={g.name} />
