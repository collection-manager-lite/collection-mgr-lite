<script lang="ts">
	import { enhance } from '$app/forms';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { withToast } from '#lib/forms.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import ContactFields from './contact-fields.svelte';

	let { data } = $props();
	type Row = (typeof data.contacts)[number];
	let addOpen = $state(false);
	let busy = $state(false);
	const kindLabel = (k: string) => data.kinds.find((x) => x.value === k)?.label ?? k;

	const columns = $derived<DataColumn<Row>[]>([
		{ id: 'name', header: 'Name', value: (r) => r.name, filter: 'text', hideable: false, cellClass: 'font-medium' },
		{ id: 'kind', header: 'Kind', value: (r) => r.kind, filter: 'select', options: data.kinds.map((k) => ({ value: k.value, label: k.label })), class: 'hidden md:table-cell' },
		{ id: 'email', header: 'Email', value: (r) => r.email ?? '', filter: 'text', class: 'hidden lg:table-cell' },
		{ id: 'phone', header: 'Phone', value: (r) => r.phone ?? '', filter: 'text', class: 'hidden lg:table-cell' },
		{ id: 'loans', header: 'Loans', value: (r) => r.loans, cellClass: 'tabular-nums' },
		{ id: 'objects', header: 'Objects', value: (r) => r.objects, class: 'hidden md:table-cell', cellClass: 'tabular-nums' },
		{
			id: 'state',
			header: 'State',
			value: (r) => (r.active ? 'active' : 'retired'),
			filter: 'select',
			options: [
				{ value: 'active', label: 'Active' },
				{ value: 'retired', label: 'Retired' }
			]
		}
	]);
</script>

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'name'}<a href="/admin/contacts/{r.id}" class="hover:underline">{r.name}</a>
	{:else if id === 'kind'}{kindLabel(r.kind)}
	{:else if id === 'email'}{r.email ?? ''}
	{:else if id === 'phone'}{r.phone ?? ''}
	{:else if id === 'loans'}{r.loans}
	{:else if id === 'objects'}{r.objects}
	{:else if id === 'state'}{#if r.active}<Badge variant="success">Active</Badge>{:else}<Badge variant="outline">Retired</Badge>{/if}
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			<li>
				<a href="/admin/contacts/{r.id}" class="block px-4 py-3 {r.active ? '' : 'opacity-60'}">
					<span class="block font-medium">{r.name}</span>
					<span class="block text-sm text-muted-foreground">{kindLabel(r.kind)}{r.email ? ` · ${r.email}` : ''}</span>
					<span class="block text-xs text-muted-foreground">{r.loans} loan{r.loans === 1 ? '' : 's'}, {r.objects} object{r.objects === 1 ? '' : 's'}</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Contacts' }]} />
<PageHeader title="Contacts" description="People and organisations you deal with: donors, owners, lenders and borrowers. Contact details are staff only." helpTopic="contacts">
	{#snippet actions()}<Button onclick={() => (addOpen = true)}><Plus /> Add contact</Button>{/snippet}
</PageHeader>

<IntroBanner id="contacts">
	One list for everyone you deal with. A donor added in Object entry appears here too, so the same contact can later lend or borrow objects.
</IntroBanner>

<div class="rounded-xl border bg-card shadow-xs">
	<DataTable id="contacts" {columns} rows={data.contacts} rowKey={(r) => r.id} {cell} {mobile} noun="contacts">
		{#snippet empty()}
			<EmptyState title="No contacts yet">
				{#snippet children()}Contacts are added for you when you record who brought an object in, or you can add a lender or borrower here.{/snippet}
				{#snippet actions()}<Button onclick={() => (addOpen = true)}><Plus /> Add contact</Button>{/snippet}
			</EmptyState>
		{/snippet}
	</DataTable>
</div>

<Dialog.Root bind:open={addOpen}>
	<Dialog.Content class="sm:max-w-lg">
		<Dialog.Header>
			<Dialog.Title>Add a contact</Dialog.Title>
			<Dialog.Description>A person or organisation, such as a lender, borrower or donor.</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/create" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-4">
			<ContactFields kinds={data.kinds} idPrefix="new" />
			<Dialog.Footer><Button type="submit" disabled={busy}>Add contact</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
