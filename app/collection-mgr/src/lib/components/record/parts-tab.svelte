<script lang="ts">
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import type { RecordData } from './types.ts';

	let { data }: { data: RecordData } = $props();
	const locName = (id: number) => data.locations.find((l) => l.id === id)?.path ?? '';
	type Part = RecordData['parts'][number];
	const statusLabels: Record<string, string> = { received: 'Received', under_review: 'Under review', accessioned: 'Accessioned', exited: 'Exited', deleted: 'Deleted' };
	const columns: DataColumn<Part>[] = [
		{ id: 'number', header: 'Number', value: (p) => p.accessionNumber ?? p.objectNumber, filter: 'text', hideable: false },
		{ id: 'title', header: 'Title', value: (p) => p.title, filter: 'text' },
		{ id: 'location', header: 'Location', value: (p) => locName(p.locationId), filter: 'text', class: 'hidden md:table-cell' },
		{ id: 'status', header: 'Status', value: (p) => p.status, filter: 'select', options: Object.entries(statusLabels).map(([value, label]) => ({ value, label })) }
	];
</script>

{#snippet cell({ row: p, id, value }: { row: Part; id: string; value: unknown })}
	{#if id === 'number' || id === 'title'}<a class="hover:underline" href="/admin/objects/{p.objectNumber}">{value}</a>
	{:else if id === 'status'}<StatusBadge status={p.status} />
	{:else}{value}{/if}
{/snippet}

<section class="rounded-xl border bg-card shadow-xs">
	<p class="border-b px-5 py-3 text-sm text-muted-foreground">
		Parts belong to this object, for example the cups of a tea set. To add a part, edit the part's record and set "Part of" to this object.
	</p>
	{#if data.parts.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">This object has no parts.</p>
	{:else}
		<DataTable id="record-parts" {columns} rows={data.parts} rowKey={(p) => p.id} {cell} noun="parts" />
	{/if}
</section>
