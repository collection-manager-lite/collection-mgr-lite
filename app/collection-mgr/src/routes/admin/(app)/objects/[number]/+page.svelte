<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import { PageHeader } from '#lib/components/help/index.ts';
	import HistoryTab from '#lib/components/record/history-tab.svelte';
	import LocationTab from '#lib/components/record/location-tab.svelte';
	import MediaTab from '#lib/components/record/media-tab.svelte';
	import PartsTab from '#lib/components/record/parts-tab.svelte';
	import SummaryTab from '#lib/components/record/summary-tab.svelte';
	import ValuationsTab from '#lib/components/record/valuations-tab.svelte';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import DecisionDialog from '#lib/components/records/decision-dialog.svelte';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import VisibilityDialog from '#lib/components/records/visibility-dialog.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { withToast } from '#lib/forms.ts';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Printer from '@lucide/svelte/icons/printer';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { data } = $props();
	const o = $derived(data.object);
	const isAdmin = $derived(page.data.user?.role === 'admin');
	const readOnly = $derived(o.status === 'deleted' || o.status === 'exited');
	const inEntry = $derived(o.status === 'received' || o.status === 'under_review');
	let decideOpen = $state(false);
	let visOpen = $state(false);
	let deleteOpen = $state(false);
	let numberOpen = $state(false);
	const reason = $derived(data.lookups.restricted_reason.find((r) => r.id === o.restrictedReasonId)?.label);

	const stageCrumb = $derived(
		o.status === 'accessioned'
			? { href: '/admin/objects', label: 'Objects' }
			: o.decision === 'approved' || o.decision === 'declined'
				? { href: '/admin/accessioning', label: 'Accessioning' }
				: inEntry
					? { href: '/admin/entry', label: 'Object entry' }
					: { href: '/admin/objects?status=all', label: 'Objects' }
	);
	const tabs = $derived([
		{ value: 'summary', label: 'Summary' },
		{ value: 'media', label: `Media (${data.media.filter((m) => m.active).length})` },
		{ value: 'location', label: 'Location' },
		{ value: 'history', label: 'History' },
		{ value: 'valuations', label: `Valuations (${data.valuations.filter((v) => v.active).length})` },
		...(data.parts.length ? [{ value: 'parts', label: `Parts (${data.parts.length})` }] : [])
	]);
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, stageCrumb, { label: o.accessionNumber ?? o.objectNumber }]} />
<PageHeader title={o.title} helpTopic="object-record">
	{#snippet actions()}
		{#if o.status === 'received'}
			<form method="POST" action="?/review" use:enhance={withToast()}><Button type="submit" variant="outline">Start review</Button></form>
			<Button onclick={() => (decideOpen = true)}>Approve or decline</Button>
		{:else if o.status === 'under_review' && !o.decision}
			<Button onclick={() => (decideOpen = true)}>Decide</Button>
		{:else if inEntry && o.decision === 'approved'}
			<Button href="/admin/accessioning/accession?ids={o.id}">Accession</Button>
		{/if}
		{#if !readOnly}<Button variant="outline" href="/admin/objects/{o.objectNumber}/edit"><Pencil /> Edit</Button>{/if}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="icon" aria-label="More actions"><Ellipsis /></Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-56">
				{#if !readOnly}<DropdownMenu.Item onclick={() => (visOpen = true)}>Change visibility</DropdownMenu.Item>{/if}
				<DropdownMenu.Item onclick={() => window.print()}><Printer /> Print record</DropdownMenu.Item>
				{#if inEntry && o.decision}
					<DropdownMenu.Item onclick={() => document.getElementById('undo-decision')?.click()}>Undo decision</DropdownMenu.Item>
				{/if}
				{#if isAdmin}
					<DropdownMenu.Separator />
					<DropdownMenu.Label>Admin</DropdownMenu.Label>
					{#if o.accessionNumber && !readOnly}<DropdownMenu.Item onclick={() => (numberOpen = true)}>Change accession number</DropdownMenu.Item>{/if}
					{#if inEntry}<DropdownMenu.Item class="text-destructive" onclick={() => (deleteOpen = true)}>Delete (entered in error)</DropdownMenu.Item>{/if}
					{#if o.status === 'deleted'}<DropdownMenu.Item onclick={() => document.getElementById('restore-object')?.click()}>Restore</DropdownMenu.Item>{/if}
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/snippet}
</PageHeader>

<form method="POST" action="?/undoDecision" use:enhance={withToast()} class="hidden"><button id="undo-decision">Undo decision</button></form>
<form method="POST" action="?/restore" use:enhance={withToast()} class="hidden"><button id="restore-object">Restore</button></form>

<div class="-mt-4 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
	{#if o.accessionNumber}<span>Accession <span class="font-mono font-semibold">{o.accessionNumber}</span></span>{/if}
	<span>Object <span class="font-semibold">{o.objectNumber}</span></span>
	<StatusBadge status={o.status} decision={o.decision} />
	<VisibilityBadge value={o.visibility} {reason} />
</div>

{#if o.visibility === 'restricted'}
	<Alert variant="warning" class="mb-4">
		<TriangleAlert />
		<p><strong>Restricted: {reason}.</strong> {o.restrictedNote ?? 'Check before showing or sharing this object.'}</p>
	</Alert>
{/if}
{#if o.status === 'deleted'}
	<Alert variant="destructive" class="mb-4"><TriangleAlert /><p>This object was deleted because it was entered in error. It is hidden from lists and counts. An Admin can restore it.</p></Alert>
{:else if inEntry && o.decision === 'declined'}
	<Alert class="mb-4"><p>Declined. Return it to its owner; recording the return (Object exit) arrives in the next build phase. Changed your mind? Use Undo decision in the menu.</p></Alert>
{:else if inEntry && o.decision === 'approved'}
	<Alert variant="success" class="mb-4"><p>Approved for the collection. Press <strong>Accession</strong> to give it an accession number.</p></Alert>
{/if}

<div class="mb-4 print:hidden"><LinkTabs value={data.tab} items={tabs} /></div>

{#if data.tab === 'media'}
	<MediaTab {data} {readOnly} />
{:else if data.tab === 'location'}
	<LocationTab {data} {readOnly} />
{:else if data.tab === 'history'}
	<HistoryTab {data} />
{:else if data.tab === 'valuations'}
	<ValuationsTab {data} {readOnly} />
{:else if data.tab === 'parts'}
	<PartsTab {data} />
{:else}
	<SummaryTab {data} />
{/if}

<DecisionDialog bind:open={decideOpen} ids={[o.id]} />
<VisibilityDialog bind:open={visOpen} ids={[o.id]} reasons={data.lookups.restricted_reason} />

<Dialog.Root bind:open={deleteOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Delete {o.objectNumber}?</Dialog.Title>
			<Dialog.Description>Only for objects entered in error, such as a duplicate. Nothing is erased: the record is hidden and an Admin can restore it.</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/delete" use:enhance={withToast({ onSuccess: () => (deleteOpen = false) })} class="grid gap-4">
			<div class="grid gap-2">
				<Label for="del-reason">Why?</Label>
				<Input id="del-reason" name="reason" required placeholder="For example: entered twice, see OBJ-000124" />
			</div>
			<Dialog.Footer><Button type="submit" variant="destructive">Delete</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={numberOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Change accession number</Dialog.Title>
			<Dialog.Description>Admin correction. The old and new numbers and your reason are kept in the history.</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/accessionNumber" use:enhance={withToast({ onSuccess: () => (numberOpen = false) })} class="grid gap-4">
			<div class="grid gap-2">
				<Label for="acc-new">New accession number</Label>
				<Input id="acc-new" name="accessionNumber" value={o.accessionNumber} required class="font-mono" />
			</div>
			<div class="grid gap-2">
				<Label for="acc-reason">Reason</Label>
				<Input id="acc-reason" name="reason" required placeholder="For example: typing error at accession" />
			</div>
			<Dialog.Footer><Button type="submit">Change number</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
