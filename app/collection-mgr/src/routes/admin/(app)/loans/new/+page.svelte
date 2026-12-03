<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import LoanForm from '#lib/components/records/loan-form.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	let busy = $state(false);
	const out = $derived(data.direction === 'out');
	const empty = {
		contactName: null,
		purpose: null,
		venue: null,
		startDate: null,
		dueDate: null,
		insuranceValue: null,
		insuranceCurrency: null,
		insuranceNote: null,
		creditLine: null,
		conditions: null,
		notes: null
	};
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: `/admin/loans?tab=${data.direction}`, label: 'Loans' }, { label: out ? 'New loan out' : 'New loan in' }]} />
<PageHeader
	title={out ? 'New loan out' : 'New loan in'}
	description={out
		? 'Lend objects to another organisation. Start with who is borrowing and when; add the objects on the next page.'
		: 'Borrow objects from a lender. Start with who is lending and when; record the objects on the next page.'}
	helpTopic="loans"
/>

<form method="POST" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid max-w-2xl gap-4 rounded-xl border bg-card p-5 shadow-xs">
	{#key data.direction}
		<LoanForm direction={data.direction} contacts={data.contacts} currency={data.display.currency} value={{ ...empty, partyId: data.party }} />
	{/key}
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" href="/admin/loans?tab={data.direction}">Cancel</Button>
		<Button type="submit" disabled={busy}>{out ? 'Create loan out' : 'Create loan in'}</Button>
	</div>
</form>
