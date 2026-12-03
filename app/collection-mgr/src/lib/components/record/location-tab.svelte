<script lang="ts">
	import MoveDialog from '#lib/components/records/move-dialog.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	let moveOpen = $state(false);
	const here = $derived(data.locations.find((l) => l.id === data.object.currentLocationId));
</script>

<div class="grid gap-4">
	<section class="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<MapPin class="size-6 text-muted-foreground" />
		<div class="min-w-0 flex-1">
			<p class="text-xs text-muted-foreground">Current location</p>
			<p class="font-semibold">{here?.path ?? 'A retired location'}</p>
			{#if here}<p class="text-xs text-muted-foreground">Code {here.code}{#if here.isPublicDisplay}, on public display{/if}</p>{/if}
		</div>
		{#if here?.id === data.display.intakeLocationId}<Badge variant="warning">Still in Intake</Badge>{/if}
		{#if !readOnly}<Button onclick={() => (moveOpen = true)}>Move</Button>{/if}
	</section>

	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 font-semibold">Location history</h2>
		{#if data.moves.length === 0}
			<p class="px-5 py-6 text-sm text-muted-foreground">No moves recorded yet.</p>
		{:else}
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>When</Table.Head>
						<Table.Head>From</Table.Head>
						<Table.Head>To</Table.Head>
						<Table.Head class="hidden md:table-cell">By</Table.Head>
						<Table.Head class="hidden md:table-cell">Reason</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.moves as m (m.id)}
						<Table.Row>
							<Table.Cell class="whitespace-nowrap">{formatDateTime(m.at, data.display.dateFormat, data.display.timeZone)}</Table.Cell>
							<Table.Cell>{m.fromName ?? 'Arrived'}</Table.Cell>
							<Table.Cell>{m.toName}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">{m.firstName ? `${m.firstName} ${m.lastName}` : ''}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">{m.reason ?? ''}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		{/if}
	</section>
</div>

<MoveDialog bind:open={moveOpen} ids={[data.object.id]} locations={data.locations} />
