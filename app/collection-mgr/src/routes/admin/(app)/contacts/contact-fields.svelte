<script lang="ts">
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';

	/** The fields of a contact, shared by Add contact and the contact's own page. */
	let {
		kinds,
		value = { name: '', kind: 'organisation', email: null, phone: null, address: null, notes: null },
		idPrefix = 'c'
	}: {
		kinds: { value: string; label: string }[];
		value?: { name: string; kind: string; email: string | null; phone: string | null; address: string | null; notes: string | null };
		idPrefix?: string;
	} = $props();
	const hint = 'text-xs text-muted-foreground';
</script>

<div class="grid gap-2">
	<Label for="{idPrefix}-name">Name</Label>
	<Input id="{idPrefix}-name" name="name" value={value.name} required maxlength={200} placeholder="For example: Riverside Regional Gallery" />
</div>
<div class="grid gap-2">
	<Label for="{idPrefix}-kind">Kind</Label>
	<NativeSelect class="w-full" id="{idPrefix}-kind" name="kind" value={value.kind}>
		{#each kinds as k (k.value)}<option value={k.value}>{k.label}</option>{/each}
	</NativeSelect>
</div>
<div class="grid gap-4 sm:grid-cols-2">
	<div class="grid gap-2">
		<Label for="{idPrefix}-email">Email</Label>
		<Input id="{idPrefix}-email" name="email" type="email" value={value.email ?? ''} />
	</div>
	<div class="grid gap-2">
		<Label for="{idPrefix}-phone">Phone</Label>
		<Input id="{idPrefix}-phone" name="phone" value={value.phone ?? ''} />
	</div>
</div>
<div class="grid gap-2">
	<Label for="{idPrefix}-address">Address</Label>
	<Textarea id="{idPrefix}-address" name="address" value={value.address ?? ''} rows={3} />
	<p class={hint}>Printed on loan agreements.</p>
</div>
<div class="grid gap-2">
	<Label for="{idPrefix}-notes">Notes</Label>
	<Textarea id="{idPrefix}-notes" name="notes" value={value.notes ?? ''} rows={3} placeholder="Contact person, how they like to be contacted" />
	<p class={hint}>Contact details and notes are staff only. They never appear on the website or in the open API.</p>
</div>
