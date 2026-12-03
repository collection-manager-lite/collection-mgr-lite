<script lang="ts">
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import * as Table from '#lib/components/ui/table/index.ts';
	import type { RecordData } from './types.ts';

	let { data }: { data: RecordData } = $props();
	const locName = (id: number) => data.locations.find((l) => l.id === id)?.path ?? '';
</script>

<section class="rounded-xl border bg-card shadow-xs">
	<p class="border-b px-5 py-3 text-sm text-muted-foreground">
		Parts belong to this object, for example the cups of a tea set. To add a part, edit the part's record and set "Part of" to this object.
	</p>
	{#if data.parts.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">This object has no parts.</p>
	{:else}
		<Table.Root>
			<Table.Header>
				<Table.Row>
					<Table.Head>Number</Table.Head>
					<Table.Head>Title</Table.Head>
					<Table.Head class="hidden md:table-cell">Location</Table.Head>
					<Table.Head>Status</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.parts as p (p.id)}
					<Table.Row>
						<Table.Cell><a class="hover:underline" href="/admin/objects/{p.objectNumber}">{p.accessionNumber ?? p.objectNumber}</a></Table.Cell>
						<Table.Cell><a class="hover:underline" href="/admin/objects/{p.objectNumber}">{p.title}</a></Table.Cell>
						<Table.Cell class="hidden md:table-cell">{locName(p.locationId)}</Table.Cell>
						<Table.Cell><StatusBadge status={p.status} /></Table.Cell>
					</Table.Row>
				{/each}
			</Table.Body>
		</Table.Root>
	{/if}
</section>
