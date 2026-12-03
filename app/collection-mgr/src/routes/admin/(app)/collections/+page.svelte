<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	type G = (typeof data.groups)[number];
	const columns: DataColumn<G>[] = [
		{ id: 'name', header: 'Name', value: (g) => g.name, filter: 'text', hideable: false },
		{ id: 'from', header: 'From', value: (g) => g.sourceName ?? '', filter: 'text', class: 'hidden md:table-cell' },
		{ id: 'objects', header: 'Objects', value: (g) => g.objects },
		{
			id: 'visibility',
			header: 'Visibility',
			value: (g) => g.visibility,
			filter: 'select',
			options: [
				{ value: 'public', label: 'Public' },
				{ value: 'private', label: 'Private' }
			]
		},
		{ id: 'actions', header: 'Actions', srOnly: true, cellClass: 'text-right' }
	];
	let open = $state(false);
	let editing = $state({ id: 0, name: '', description: '', acquisitionReference: '', sourceName: '', visibility: 'private', active: true });
	function start(g: G | null) {
		editing = g
			? { id: g.id, name: g.name, description: g.description ?? '', acquisitionReference: g.acquisitionReference ?? '', sourceName: g.sourceName ?? '', visibility: g.visibility, active: g.active }
			: { id: 0, name: '', description: '', acquisitionReference: '', sourceName: '', visibility: 'private', active: true };
		open = true;
	}
</script>

{#snippet retiredSwitch()}
	<label class="flex items-center gap-2 text-sm">
		<Switch checked={data.showRetired} onCheckedChange={(v) => goto(v ? '?retired=1' : '?', { replace: true, reset: false })} aria-label="Show retired collections" />
		Show retired
	</label>
{/snippet}

{#snippet cell({ row: g, id }: { row: G; id: string })}
	{#if id === 'name'}<span class="font-medium">{g.name}</span> {#if !g.active}<Badge variant="outline">Retired</Badge>{/if}
	{:else if id === 'from'}{g.sourceName ?? ''}
	{:else if id === 'objects'}<a class="hover:underline" href="/admin/objects?status=all&group={g.id}">{g.objects}</a>
	{:else if id === 'visibility'}<VisibilityBadge value={g.visibility} />
	{:else if id === 'actions'}<Button variant="outline" size="sm" onclick={() => start(g)}>Edit</Button>
	{/if}
{/snippet}

<PageHeader title="Collections" description="Groups of objects that arrived together, such as a donated pottery collection." helpTopic="collections">
	{#snippet actions()}<Button onclick={() => start(null)}><Plus /> Add collection</Button>{/snippet}
</PageHeader>

<IntroBanner id="collections">
	A collection group keeps objects that came in together linked, even when they are stored in different places. You can also create one
	while accessioning.
</IntroBanner>

<div class="rounded-xl border bg-card shadow-xs">
	<DataTable id="collections" {columns} rows={data.groups} rowKey={(g) => g.id} {cell} rowClass={(g) => (g.active ? '' : 'text-muted-foreground')} noun="collections">
		{#snippet toolbar()}{@render retiredSwitch()}{/snippet}
		{#snippet empty()}
			<EmptyState title="No collection groups yet">
				{#snippet children()}When a whole collection arrives at once, group its objects here so they stay linked.{/snippet}
				{#snippet actions()}<Button onclick={() => start(null)}><Plus /> Add collection</Button>{/snippet}
			</EmptyState>
		{/snippet}
	</DataTable>
</div>

<Sheet.Root bind:open>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">{editing.id ? 'Edit collection' : 'Add a collection'}</Sheet.Title>
		<form method="POST" action="?/save" use:enhance={withToast({ onSuccess: () => (open = false) })} class="mt-4 grid gap-4">
			{#if editing.id}<input type="hidden" name="id" value={editing.id} />{/if}
			<div class="grid gap-2"><Label for="g-name">Name</Label><Input id="g-name" name="name" bind:value={editing.name} required placeholder="For example: Hartley kiln pottery collection" /></div>
			<div class="grid gap-2"><Label for="g-desc">Description</Label><Textarea id="g-desc" name="description" bind:value={editing.description} rows={3} /></div>
			<div class="grid gap-2"><Label for="g-src">Came from</Label><Input id="g-src" name="sourceName" bind:value={editing.sourceName} placeholder="Donor, vendor or previous owner" /></div>
			<div class="grid gap-2"><Label for="g-ref">Acquisition reference</Label><Input id="g-ref" name="acquisitionReference" bind:value={editing.acquisitionReference} placeholder="For example: 2026.3" /></div>
			<div class="grid gap-2">
				<Label for="g-vis">Visibility</Label>
				<NativeSelect class="w-full" id="g-vis" name="visibility" bind:value={editing.visibility}>
					<option value="public">Public (can have its own page on the website)</option>
					<option value="private">Private (staff only)</option>
				</NativeSelect>
			</div>
			<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
				{#if editing.id}
					<Button type="submit" variant="ghost" formaction={editing.active ? '?/retire' : '?/restore'} class={editing.active ? 'text-destructive' : ''}>{editing.active ? 'Retire' : 'Restore'}</Button>
				{:else}<span></span>{/if}
				<Button type="submit">Save</Button>
			</div>
		</form>
	</Sheet.Content>
</Sheet.Root>
