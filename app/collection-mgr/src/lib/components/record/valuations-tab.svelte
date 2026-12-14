<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDay, formatMoney } from '#lib/format.ts';
	import Lock from '@lucide/svelte/icons/lock';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	let form = $state<HTMLFormElement | null>(null);
	/**
	 * Clears the amount, valuer and notes after a valuation is added. A full form.reset() also
	 * emptied the date picker's state, so the next valuation could not be saved without a reload;
	 * the currency, date and type stay as they were, ready for the next entry.
	 */
	function clearForNext() {
		for (const n of ['amount', 'valuer', 'notes']) {
			const el = form?.elements.namedItem(n);
			if (el instanceof HTMLInputElement) el.value = '';
		}
	}
	const typeLabel = (t: string) => data.valuationTypes.find((x) => x.value === t)?.label ?? t;
	type Valuation = RecordData['valuations'][number];
	// The list arrives newest first, so the first active one is the latest, whatever order it is shown in.
	const latestId = $derived(data.valuations.find((v) => v.active)?.id);
	const columns = $derived<DataColumn<Valuation>[]>([
		{ id: 'date', header: 'Date', value: (v) => String(v.valuedOn), filter: 'date', hideable: false },
		{ id: 'amount', header: 'Amount', value: (v) => Number(v.amount), cellClass: 'tabular-nums' },
		{ id: 'type', header: 'Type', value: (v) => v.type, filter: 'select', options: data.valuationTypes.map((t) => ({ value: t.value, label: t.label })) },
		{ id: 'valuer', header: 'Valuer', value: (v) => v.valuer ?? '', filter: 'text', class: 'hidden md:table-cell' },
		{ id: 'notes', header: 'Notes', value: (v) => v.notes ?? '', filter: 'text', class: 'hidden md:table-cell' },
		{ id: 'actions', header: 'Actions', srOnly: true, cellClass: 'text-right' }
	]);
</script>

{#snippet cell({ row: v, id, value }: { row: Valuation; id: string; value: unknown })}
	{#if id === 'date'}{formatDay(v.valuedOn, data.display.dateFormat)} {#if v.id === latestId}<Badge variant="secondary">Latest</Badge>{/if}
	{:else if id === 'amount'}{formatMoney(v.amount, v.currency)}
	{:else if id === 'type'}{typeLabel(v.type)}
	{:else if id === 'actions'}
		{#if !readOnly}
			<form method="POST" action="?/valuationRetire" use:enhance={withToast()}>
				<input type="hidden" name="valuationId" value={v.id} />
				<input type="hidden" name="active" value={v.active ? '0' : '1'} />
				<Button type="submit" variant="ghost" size="sm">{v.active ? 'Retire' : 'Restore'}</Button>
			</form>
		{/if}
	{:else}{value}{/if}
{/snippet}

<div class="grid gap-4">
	<p class="flex items-center gap-2 text-sm text-muted-foreground">
		<Lock class="size-4" /> Valuations are for staff only. They never appear on the website or in the API, whatever the object's visibility.
	</p>
	{#if !readOnly}
		<form bind:this={form} method="POST" action="?/valuationAdd" use:enhance={withToast({ onSuccess: clearForNext })} class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
			<h2 class="font-semibold">Add a valuation</h2>
			<div class="grid gap-4 md:grid-cols-4">
				<div class="grid gap-2">
					<Label for="v-amount">Amount</Label>
					<Input id="v-amount" name="amount" inputmode="decimal" required placeholder="0.00" />
				</div>
				<div class="grid gap-2">
					<Label for="v-currency">Currency</Label>
					<Input id="v-currency" name="currency" value={data.display.currency} maxlength={3} class="uppercase" required />
				</div>
				<div class="grid gap-2">
					<Label for="v-date">Date</Label>
					<DatePicker id="v-date" name="valuedOn" value={data.today} required {...page.data.dates} />
				</div>
				<div class="grid gap-2">
					<Label for="v-type">Type</Label>
					<NativeSelect class="w-full" id="v-type" name="type">
						{#each data.valuationTypes as t (t.value)}<option value={t.value}>{t.label}</option>{/each}
					</NativeSelect>
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="v-valuer">Valuer</Label>
					<Input id="v-valuer" name="valuer" placeholder="Person or company who gave the value" />
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="v-notes">Notes</Label>
					<Input id="v-notes" name="notes" />
				</div>
			</div>
			<div><Button type="submit">Add valuation</Button></div>
		</form>
	{/if}

	<section class="rounded-xl border bg-card shadow-xs">
		{#if data.valuations.length === 0}
			<p class="px-5 py-6 text-sm text-muted-foreground">No valuations recorded. Add one when the object is valued for insurance or sale.</p>
		{:else}
			<DataTable id="record-valuations" {columns} rows={data.valuations} rowKey={(v) => v.id} {cell} rowClass={(v) => (v.active ? '' : 'text-muted-foreground line-through')} noun="valuations" />
		{/if}
	</section>
</div>
