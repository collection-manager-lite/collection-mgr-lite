<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDay, formatMoney } from '#lib/format.ts';
	import Lock from '@lucide/svelte/icons/lock';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	let form = $state<HTMLFormElement | null>(null);
	const typeLabel = (t: string) => data.valuationTypes.find((x) => x.value === t)?.label ?? t;
</script>

<div class="grid gap-4">
	<p class="flex items-center gap-2 text-sm text-muted-foreground">
		<Lock class="size-4" /> Valuations are for staff only. They never appear on the website or in the API, whatever the object's visibility.
	</p>
	{#if !readOnly}
		<form bind:this={form} method="POST" action="?/valuationAdd" use:enhance={withToast({ onSuccess: () => form?.reset() })} class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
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
			<Table.Root>
				<Table.Header>
					<Table.Row>
						<Table.Head>Date</Table.Head>
						<Table.Head>Amount</Table.Head>
						<Table.Head>Type</Table.Head>
						<Table.Head class="hidden md:table-cell">Valuer</Table.Head>
						<Table.Head class="hidden md:table-cell">Notes</Table.Head>
						<Table.Head><span class="sr-only">Actions</span></Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each data.valuations as v, i (v.id)}
						<Table.Row class={v.active ? '' : 'text-muted-foreground line-through'}>
							<Table.Cell>{formatDay(v.valuedOn, data.display.dateFormat)} {#if i === 0 && v.active}<Badge variant="secondary">Latest</Badge>{/if}</Table.Cell>
							<Table.Cell class="tabular-nums">{formatMoney(v.amount, v.currency)}</Table.Cell>
							<Table.Cell>{typeLabel(v.type)}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">{v.valuer ?? ''}</Table.Cell>
							<Table.Cell class="hidden md:table-cell">{v.notes ?? ''}</Table.Cell>
							<Table.Cell class="text-right">
								{#if !readOnly}
									<form method="POST" action="?/valuationRetire" use:enhance={withToast()}>
										<input type="hidden" name="valuationId" value={v.id} />
										<input type="hidden" name="active" value={v.active ? '0' : '1'} />
										<Button type="submit" variant="ghost" size="sm">{v.active ? 'Retire' : 'Restore'}</Button>
									</form>
								{/if}
							</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
			</Table.Root>
		{/if}
	</section>
</div>
