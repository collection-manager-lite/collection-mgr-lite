<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import * as Table from '#lib/components/ui/table/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let group = $state(data.together && data.proposal.length > 1 ? 'new' : '');
	const methods = $derived(data.lookups.acquisition_method.filter((m) => m.active));
	const total = $derived(data.proposal.reduce((n, p) => n + 1 + p.parts.length, 0));
	const otherHref = $derived(`?ids=${data.ids.join(',')}${data.together ? '' : '&together=1'}`);
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/accessioning', label: 'Accessioning' }, { label: 'Accession' }]} />
<PageHeader
	title="Accept into the collection"
	description="Check the numbers and record how the objects were acquired. This makes them part of the collection."
	helpTopic="accessioning-objects"
/>

<form method="POST" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-6">
	<section class="rounded-xl border bg-card shadow-xs">
		<div class="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4">
			<div>
				<h2 class="text-lg font-semibold">Accession numbers</h2>
				<p class="text-sm text-muted-foreground">
					{data.together ? 'These objects share one acquisition number.' : 'Each object gets its own acquisition number.'} Change a number
					if you need to; it must be unique.
				</p>
			</div>
			{#if data.proposal.length > 1}
				<Button variant="outline" size="sm" href={otherHref} data-sveltekit-replacestate
					>{data.together ? 'Number separately instead' : 'Number as one acquisition instead'}</Button
				>
			{/if}
		</div>
		<Table.Root>
			<Table.Header>
				<Table.Row>
					<Table.Head>Object number</Table.Head>
					<Table.Head>Title</Table.Head>
					<Table.Head class="w-56">Accession number</Table.Head>
				</Table.Row>
			</Table.Header>
			<Table.Body>
				{#each data.proposal as p (p.id)}
					<Table.Row>
						<Table.Cell class="font-medium">{p.objectNumber}</Table.Cell>
						<Table.Cell>{p.title}</Table.Cell>
						<Table.Cell>
							<Input name="num-{p.id}" value={p.accessionNumber} class="font-mono" required aria-label="Accession number for {p.objectNumber}" />
						</Table.Cell>
					</Table.Row>
					{#each p.parts as part (part.id)}
						<Table.Row>
							<Table.Cell class="pl-8 text-muted-foreground">{part.objectNumber}</Table.Cell>
							<Table.Cell class="text-muted-foreground">Part of {p.objectNumber}</Table.Cell>
							<Table.Cell>
								<Input name="num-{part.id}" value={part.accessionNumber} class="font-mono" required aria-label="Accession number for {part.objectNumber}" />
							</Table.Cell>
						</Table.Row>
					{/each}
				{/each}
			</Table.Body>
		</Table.Root>
		<p class="border-t px-5 py-3 text-xs text-muted-foreground">
			Format Year.Acquisition.Item, for example 2026.3.1. Parts of an object add a letter: 2026.3.1a, 2026.3.1b.
		</p>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">How they were acquired</h2>
		<div class="grid gap-4 md:grid-cols-3">
			<div class="grid gap-2">
				<Label for="acquisitionMethodId">Method</Label>
				<NativeSelect class="w-full" id="acquisitionMethodId" name="acquisitionMethodId" required>
					{#each methods as m (m.id)}<option value={String(m.id)}>{m.label}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="sourceName">Acquired from</Label>
				<Input id="sourceName" name="sourceName" list="acc-party-list" value={data.sourceName} autocomplete="off" />
				<datalist id="acc-party-list">{#each data.parties as p (p.id)}<option value={p.name}></option>{/each}</datalist>
				<p class="text-xs text-muted-foreground">Donor, vendor or previous owner. Filled in from Object entry when known.</p>
			</div>
			<div class="grid gap-2">
				<Label for="acquisitionDate">Date acquired</Label>
				<DatePicker id="acquisitionDate" name="acquisitionDate" value={data.today} max={data.today} {...data.dates} />
			</div>
		</div>
		<div class="grid gap-2">
			<Label for="acquisitionNote">Approval note</Label>
			<Textarea id="acquisitionNote" name="acquisitionNote" rows={2} placeholder="For example: approved by the collection committee, 2026-11-28" />
		</div>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="titleTransferred" class="mt-0.5" />
			<span
				><span class="font-medium">Transfer of title confirmed</span><br /><span class="text-muted-foreground"
					>The owner has signed over ownership, for example with a deed of gift. You can attach the document later.</span
				></span
			>
		</label>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">Collection group (optional)</h2>
			<p class="text-sm text-muted-foreground">Group objects that arrived together as one collection, such as a donated pottery collection.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="group">Group</Label>
				<NativeSelect class="w-full" id="group" name="group" bind:value={group}>
					<option value="">No group</option>
					<option value="new">Create a new group</option>
					{#each data.groups as g (g.id)}<option value={String(g.id)}>{g.name}</option>{/each}
				</NativeSelect>
			</div>
			{#if group === 'new'}
				<div class="grid gap-2">
					<Label for="groupName">New group name</Label>
					<Input id="groupName" name="groupName" required placeholder="For example: Hartley kiln pottery collection" />
				</div>
			{/if}
		</div>
	</section>

	<div class="flex justify-end gap-2">
		<Button variant="ghost" href="/admin/accessioning">Cancel</Button>
		<Button type="submit" disabled={busy}>Accession {total} {total === 1 ? 'object' : 'objects'}</Button>
	</div>
</form>
