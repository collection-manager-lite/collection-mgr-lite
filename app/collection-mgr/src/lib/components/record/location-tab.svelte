<script lang="ts">
	import MoveDialog from '#lib/components/records/move-dialog.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import { formatDateTime, formatDay } from '#lib/format.ts';
	import LoanStatusBadge from '#lib/components/records/loan-status-badge.svelte';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	let moveOpen = $state(false);
	type Move = RecordData['moves'][number];
	const columns: DataColumn<Move>[] = [
		{ id: 'when', header: 'When', value: (m) => new Date(m.at), filter: 'date', cellClass: 'whitespace-nowrap', hideable: false },
		{ id: 'from', header: 'From', value: (m) => m.fromName ?? 'Arrived', filter: 'text' },
		{ id: 'to', header: 'To', value: (m) => m.toName, filter: 'text' },
		{ id: 'by', header: 'By', value: (m) => (m.firstName ? `${m.firstName} ${m.lastName}` : ''), filter: 'text', class: 'hidden md:table-cell' },
		{ id: 'reason', header: 'Reason', value: (m) => m.reason ?? '', filter: 'text', class: 'hidden md:table-cell' }
	];
	const here = $derived(data.locations.find((l) => l.id === data.object.currentLocationId));
</script>

{#snippet cell({ row: m, id, value }: { row: Move; id: string; value: unknown })}
	{#if id === 'when'}{formatDateTime(m.at, data.display.dateFormat, data.display.timeZone)}{:else}{value}{/if}
{/snippet}

<div class="grid gap-4">
	<section class="flex flex-wrap items-center gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<MapPin class="size-6 text-muted-foreground" />
		<div class="min-w-0 flex-1">
			<p class="text-xs text-muted-foreground">Current location</p>
			<p class="font-semibold">{here?.path ?? 'A retired location'}</p>
			{#if here}<p class="text-xs text-muted-foreground">Code {here.code}{#if here.isPublicDisplay}, on public display{/if}</p>{/if}
		</div>
		{#if here?.id === data.display.intakeLocationId}<Badge variant="warning">Still in Intake</Badge>{/if}
		{#if data.loan?.direction === 'out'}<Button variant="outline" href="/admin/loans/{data.loan.id}">Out on loan {data.loan.loanNumber}</Button>
		{:else if !readOnly}<Button onclick={() => (moveOpen = true)}>Move</Button>{/if}
	</section>

	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 font-semibold">Location history</h2>
		{#if data.moves.length === 0}
			<p class="px-5 py-6 text-sm text-muted-foreground">No moves recorded yet.</p>
		{:else}
			<DataTable id="record-moves" {columns} rows={data.moves} rowKey={(m) => m.id} {cell} noun="moves" />
		{/if}
	</section>
</div>

{#if data.loans.length}
	<section class="mt-4 rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 font-semibold">Loans</h2>
		<ul class="divide-y text-sm">
			{#each data.loans as ln (ln.id)}
				<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5">
					<a href="/admin/loans/{ln.id}" class="font-mono font-medium hover:underline">{ln.loanNumber}</a>
					<span>{ln.direction === 'out' ? 'Lent to' : 'Borrowed from'} {ln.partyName}</span>
					{#if ln.purpose}<span class="text-muted-foreground">{ln.purpose}</span>{/if}
					<span class="ml-auto text-muted-foreground"
						>{[ln.activeOn ?? ln.startDate, ln.returnedOn ?? ln.dueDate].filter(Boolean).map((d) => formatDay(d, data.display.dateFormat)).join(' to ')}</span
					>
					<LoanStatusBadge direction={ln.direction} status={ln.status} />
				</li>
			{/each}
		</ul>
	</section>
{/if}

<MoveDialog bind:open={moveOpen} ids={[data.object.id]} locations={data.locations} />
