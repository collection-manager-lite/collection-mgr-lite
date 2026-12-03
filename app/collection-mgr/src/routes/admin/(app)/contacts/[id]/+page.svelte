<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import LoanStatusBadge from '#lib/components/records/loan-status-badge.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { formatDay } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import ContactFields from '../contact-fields.svelte';

	let { data } = $props();
	const c = $derived(data.contact);
	let busy = $state(false);
	const day = (d: string | null) => (d ? formatDay(d, data.display.dateFormat) : '');
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/contacts', label: 'Contacts' }, { label: c.name }]} />
<PageHeader title={c.name} description="Contact details are staff only. Changes apply everywhere this contact is used." helpTopic="contacts">
	{#snippet actions()}
		{#if !c.active}<Badge variant="outline">Retired</Badge>{/if}
		<Button variant="outline" href="/admin/loans/new?direction=out&party={c.id}">Lend to</Button>
		<Button variant="outline" href="/admin/loans/new?direction=in&party={c.id}">Borrow from</Button>
	{/snippet}
</PageHeader>

<div class="grid gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-start">
	<section class="rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Details</h2>
		<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="mt-4 grid gap-4">
			{#key c.updatedAt}<ContactFields kinds={data.kinds} value={c} />{/key}
			<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
				<Button type="submit" variant="ghost" formaction={c.active ? '?/retire' : '?/restore'} class={c.active ? 'text-destructive' : ''}>{c.active ? 'Retire' : 'Restore'}</Button>
				<Button type="submit" disabled={busy}>Save</Button>
			</div>
		</form>
	</section>

	<div class="grid gap-6">
		<section class="rounded-xl border bg-card shadow-xs">
			<h2 class="border-b p-4 text-lg font-semibold">Loans</h2>
			{#if data.loans.length}
				<ul class="divide-y">
					{#each data.loans as ln (ln.id)}
						<li class="flex flex-wrap items-center gap-3 px-4 py-3">
							<a href="/admin/loans/{ln.id}" class="font-mono font-medium hover:underline">{ln.loanNumber}</a>
							<span class="text-sm text-muted-foreground">{ln.direction === 'out' ? 'Lent to them' : 'Borrowed from them'}</span>
							<span class="min-w-0 flex-1 truncate text-sm">{ln.purpose ?? ''}</span>
							{#if ln.dueDate}<span class="text-sm text-muted-foreground">Due back {day(ln.dueDate)}</span>{/if}
							<LoanStatusBadge direction={ln.direction} status={ln.status} />
						</li>
					{/each}
				</ul>
			{:else}
				<p class="px-4 py-8 text-center text-sm text-muted-foreground">No loans with this contact yet. Use Lend to or Borrow from to start one.</p>
			{/if}
		</section>

		<section class="rounded-xl border bg-card shadow-xs">
			<h2 class="border-b p-4 text-lg font-semibold">Objects they brought in or gave</h2>
			{#if data.objects.length}
				<ul class="divide-y">
					{#each data.objects as ob (ob.id)}
						<li class="flex items-center gap-3 px-4 py-2.5">
							<a href="/admin/objects/{ob.objectNumber}" class="min-w-0 flex-1 truncate hover:underline">
								<span class="font-medium">{ob.title}</span>
								<span class="text-sm text-muted-foreground"> {ob.accessionNumber ?? ob.objectNumber}</span>
							</a>
							<StatusBadge status={ob.status} />
						</li>
					{/each}
				</ul>
			{:else}
				<p class="px-4 py-8 text-center text-sm text-muted-foreground">No objects are recorded as coming from this contact.</p>
			{/if}
		</section>
	</div>
</div>
