<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { page } from '$app/state';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { partyRole } from '#lib/loans.ts';

	interface LoanValues {
		partyId: number | null;
		contactName: string | null;
		purpose: string | null;
		venue: string | null;
		startDate: string | null;
		dueDate: string | null;
		insuranceValue: number | null;
		insuranceCurrency: string | null;
		insuranceNote: string | null;
		creditLine: string | null;
		conditions: string | null;
		notes: string | null;
	}

	/** The fields of a loan, shared by New loan and the loan's Details panel. */
	let {
		direction,
		contacts,
		value,
		currency
	}: { direction: 'out' | 'in'; contacts: { id: number; name: string }[]; value: LoanValues; currency: string } = $props();

	// svelte-ignore state_referenced_locally
	let partyId = $state(value.partyId ? String(value.partyId) : '');
	// svelte-ignore state_referenced_locally
	let startDate = $state(value.startDate ?? '');
	const role = $derived(partyRole(direction));
	const hint = 'text-xs text-muted-foreground';
</script>

<div class="grid gap-2">
	<Label for="loan-party">{role}</Label>
	<NativeSelect class="w-full" id="loan-party" name="partyId" bind:value={partyId}>
		<option value="">New contact (type the name below)</option>
		{#each contacts as c (c.id)}<option value={String(c.id)}>{c.name}</option>{/each}
	</NativeSelect>
	{#if partyId === ''}
		<Input name="partyName" required aria-label="Name of the new contact" placeholder={direction === 'out' ? 'For example: Riverside Regional Gallery' : 'For example: State Library'} />
		<p class={hint}>A new contact is added to Contacts, where you can fill in the address and phone for the agreement.</p>
	{:else}
		<p class={hint}>From <a href="/admin/contacts" class="underline">Contacts</a>. Their address and contact details are printed on the agreement.</p>
	{/if}
</div>
<div class="grid gap-2">
	<Label for="loan-contact">Contact person</Label>
	<Input id="loan-contact" name="contactName" value={value.contactName ?? ''} placeholder="Who you deal with there, if not the contact itself" />
</div>
<div class="grid gap-4 sm:grid-cols-2">
	<div class="grid gap-2">
		<Label for="loan-purpose">Purpose</Label>
		<Input id="loan-purpose" name="purpose" value={value.purpose ?? ''} placeholder="For example: exhibition title, research" />
	</div>
	<div class="grid gap-2">
		<Label for="loan-venue">Venue</Label>
		<Input id="loan-venue" name="venue" value={value.venue ?? ''} placeholder={direction === 'out' ? 'Where the objects will be' : 'Where you will show them'} />
	</div>
</div>
<div class="grid gap-4 sm:grid-cols-2">
	<div class="grid gap-2">
		<Label for="loan-start">{direction === 'out' ? 'Goes out' : 'Arrives'}</Label>
		<DatePicker id="loan-start" name="startDate" bind:value={startDate} {...page.data.dates} />
	</div>
	<div class="grid gap-2">
		<Label for="loan-due">Due back</Label>
		<DatePicker id="loan-due" name="dueDate" value={value.dueDate ?? ''} min={startDate || undefined} {...page.data.dates} />
		<p class={hint}>Flagged Due soon and listed in the weekly reminder as this date gets close.</p>
	</div>
</div>
<div class="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
	<div class="grid gap-2">
		<Label for="loan-ins">Insurance value (optional)</Label>
		<Input id="loan-ins" name="insuranceValue" inputmode="decimal" value={value.insuranceValue ?? ''} placeholder="Total for the loan" />
	</div>
	<div class="grid gap-2">
		<Label for="loan-cur">Currency</Label>
		<Input id="loan-cur" name="insuranceCurrency" value={value.insuranceCurrency ?? currency} maxlength={3} class="uppercase" />
	</div>
</div>
<div class="grid gap-2">
	<Label for="loan-insnote">Insurance note</Label>
	<Input id="loan-insnote" name="insuranceNote" value={value.insuranceNote ?? ''} placeholder="For example: borrower insures wall to wall" />
	<p class={hint}>Insurance values are staff only, like valuations.</p>
</div>
{#if direction === 'in'}
	<div class="grid gap-2">
		<Label for="loan-credit">Credit line</Label>
		<Input id="loan-credit" name="creditLine" value={value.creditLine ?? ''} placeholder="Filled in from Settings, Loans when left blank" />
		<p class={hint}>Shown with the borrowed objects on the website when they are Public, for example "Lent by the State Library".</p>
	</div>
{/if}
<div class="grid gap-2">
	<Label for="loan-cond">Loan conditions</Label>
	<Textarea id="loan-cond" name="conditions" value={value.conditions ?? ''} rows={3} placeholder="Display, light, handling, transport or photography conditions for this loan" />
	<p class={hint}>Printed on the agreement, above the standard terms.</p>
</div>
<div class="grid gap-2">
	<Label for="loan-notes">Staff notes</Label>
	<Textarea id="loan-notes" name="notes" value={value.notes ?? ''} rows={3} />
</div>
