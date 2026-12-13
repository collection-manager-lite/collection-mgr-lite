<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { PageHeader } from '#lib/components/help/index.ts';
	import HistoryTab from '#lib/components/record/history-tab.svelte';
	import LocationTab from '#lib/components/record/location-tab.svelte';
	import MediaTab from '#lib/components/record/media-tab.svelte';
	import StoriesTab from '#lib/components/record/stories-tab.svelte';
	import AttachmentsTab from '#lib/components/record/attachments-tab.svelte';
	import PartsTab from '#lib/components/record/parts-tab.svelte';
	import SummaryTab from '#lib/components/record/summary-tab.svelte';
	import ValuationsTab from '#lib/components/record/valuations-tab.svelte';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import DecisionDialog from '#lib/components/records/decision-dialog.svelte';
	import ExitDialog from '#lib/components/records/exit-dialog.svelte';
	import { formatDate, formatDay } from '#lib/format.ts';
	import LinkTabs from '#lib/components/records/link-tabs.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import LoanBadge from '#lib/components/records/loan-badge.svelte';
	import LocationSelect from '#lib/components/records/location-select.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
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
	import Tag from '@lucide/svelte/icons/tag';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import HazardWarning from '#lib/components/records/hazard-warning.svelte';
	import HazardIcon from '#lib/components/records/hazard-icon.svelte';

	let { data } = $props();
	const o = $derived(data.object);
	const isAdmin = $derived(page.data.user?.role === 'admin');
	const readOnly = $derived(o.status === 'deleted' || o.status === 'exited');
	const borrowed = $derived(data.loan?.direction === 'in' || data.loans.some((x) => x.direction === 'in'));
	const inEntry = $derived((o.status === 'received' || o.status === 'under_review') && !borrowed);
	let decideOpen = $state(false);
	let visOpen = $state(false);
	let deleteOpen = $state(false);
	let numberOpen = $state(false);
	let exitOpen = $state(false);
	let reverseOpen = $state(false);
	let foundOpen = $state(false);
	let foundLocation = $state('');
	const exitInProgress = $derived(!!o.exitStartedAt && o.status !== 'exited' && o.status !== 'deleted');
	const canStartExit = $derived(!o.exitStartedAt && o.status !== 'exited' && o.status !== 'deleted' && !data.loan);
	const exitReason = $derived(data.lookups.exit_reason?.find((r) => r.id === o.exitReasonId)?.label);
	const returnReasonId = $derived(data.lookups.exit_reason?.find((r) => r.active && /return/i.test(r.label))?.id ?? null);
	const reason = $derived(data.lookups.restricted_reason.find((r) => r.id === o.restrictedReasonId)?.label);
	// Hazards in pick list order; retired types still show, because the object is still hazardous.
	const hazards = $derived(data.lookups.hazard.filter((h) => o.hazardIds.includes(h.id)));

	const stageCrumb = $derived(
		borrowed && o.status !== 'exited'
			? { href: '/admin/loans?tab=in', label: 'Loans' }
			: o.status === 'exited' || (o.exitStartedAt && o.status !== 'deleted')
			? { href: '/admin/exits', label: 'Exits' }
			: o.status === 'accessioned'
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
		{ value: 'stories', label: `Stories (${data.stories.filter((x) => x.active).length})` },
		{ value: 'attachments', label: `Attachments (${data.attachments.filter((x) => x.active).length})` },
		{ value: 'location', label: 'Location' },
		{ value: 'history', label: 'History' },
		{ value: 'valuations', label: `Valuations (${data.valuations.filter((v) => v.active).length})` },
		...(data.parts.length ? [{ value: 'parts', label: `Parts (${data.parts.length})` }] : [])
	]);
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, stageCrumb, { label: o.accessionNumber ?? o.objectNumber }]} />
<PageHeader title={o.title} helpTopic="object-record">
	{#snippet actions()}
		{#if o.status === 'received' && !borrowed}
			<form method="POST" action="?/review" use:enhance={withToast()}><Button type="submit" variant="outline">Start review</Button></form>
			<Button onclick={() => (decideOpen = true)}>Approve or decline</Button>
		{:else if o.status === 'under_review' && !o.decision && !borrowed}
			<Button onclick={() => (decideOpen = true)}>Decide</Button>
		{:else if inEntry && o.decision === 'approved'}
			<Button href="/admin/accessioning/accession?ids={o.id}">Accession</Button>
		{/if}
		{#if exitInProgress}
			<form method="POST" action="?/completeExit" use:enhance={withToast()}><Button type="submit">Complete exit</Button></form>
		{:else if inEntry && o.decision === 'declined' && canStartExit}
			<Button onclick={() => (exitOpen = true)}>Return to owner</Button>
		{/if}
		{#if !readOnly}<Button variant="outline" href="/admin/objects/{o.objectNumber}/edit"><Pencil /> Edit</Button>{/if}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger>
				{#snippet child({ props })}<Button {...props} variant="outline" size="icon" aria-label="More actions"><Ellipsis /></Button>{/snippet}
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-56">
				{#if !readOnly}<DropdownMenu.Item onclick={() => (visOpen = true)}>Change visibility</DropdownMenu.Item>{/if}
				<DropdownMenu.Item onclick={() => window.print()}><Printer /> Print record</DropdownMenu.Item>
				{#if o.status !== 'deleted'}
					<DropdownMenu.Item onclick={() => goto(`/admin/labels?ids=${o.id}&back=/admin/objects/${o.objectNumber}`)}><Tag /> Print label</DropdownMenu.Item>
				{/if}
				{#if inEntry && o.decision && !o.exitStartedAt}
					<DropdownMenu.Item onclick={() => document.getElementById('undo-decision')?.click()}>Undo decision</DropdownMenu.Item>
				{/if}
				{#if canStartExit && o.status === 'accessioned'}
					<DropdownMenu.Item onclick={() => (exitOpen = true)}>Start exit</DropdownMenu.Item>
				{/if}
				{#if exitInProgress}
					<DropdownMenu.Item onclick={() => document.getElementById('cancel-exit')?.click()}>Cancel exit</DropdownMenu.Item>
				{/if}
				{#if isAdmin}
					<DropdownMenu.Separator />
					<DropdownMenu.Label>Admin</DropdownMenu.Label>
					{#if o.accessionNumber && !readOnly}<DropdownMenu.Item onclick={() => (numberOpen = true)}>Change accession number</DropdownMenu.Item>{/if}
					{#if inEntry}<DropdownMenu.Item class="text-destructive" onclick={() => (deleteOpen = true)}>Delete (entered in error)</DropdownMenu.Item>{/if}
					{#if o.status === 'deleted'}<DropdownMenu.Item onclick={() => document.getElementById('restore-object')?.click()}>Restore</DropdownMenu.Item>{/if}
					{#if o.status === 'exited'}<DropdownMenu.Item onclick={() => (reverseOpen = true)}>Reverse exit</DropdownMenu.Item>{/if}
				{/if}
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/snippet}
</PageHeader>

<form method="POST" action="?/undoDecision" use:enhance={withToast()} class="hidden"><button id="undo-decision">Undo decision</button></form>
<form method="POST" action="?/restore" use:enhance={withToast()} class="hidden"><button id="restore-object">Restore</button></form>
<form method="POST" action="?/cancelExit" use:enhance={withToast()} class="hidden"><button id="cancel-exit">Cancel exit</button></form>

<div class="-mt-4 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
	{#if o.accessionNumber}<span>Accession <span class="font-mono font-semibold">{o.accessionNumber}</span></span>{/if}
	<span>Object <span class="font-semibold">{o.objectNumber}</span></span>
	<StatusBadge status={o.status} decision={o.decision} />
	<VisibilityBadge value={o.visibility} {reason} />
	{#if hazards.length}<a href="#hazard-warning-title" class="inline-flex items-center gap-1 rounded-md border border-black bg-[#FFCC00] px-1.5 py-0.5 text-xs font-semibold text-black"><HazardIcon class="h-3 w-3.5" /> Hazardous</a>{/if}
	{#if data.loan}<LoanBadge direction={data.loan.direction} number={data.loan.loanNumber} href="/admin/loans/{data.loan.id}" />{/if}
	{#if data.stocktake.missing}<a href={data.stocktake.missing.stocktakeId ? `/admin/stocktake/${data.stocktake.missing.stocktakeId}` : undefined}><Badge variant="destructive">Missing</Badge></a>{/if}
	{#if data.stocktake.lastChecked}
		<span class="text-muted-foreground">Last checked <a href="/admin/stocktake/{data.stocktake.lastChecked.stocktakeId}" class="hover:underline">{formatDate(data.stocktake.lastChecked.at, data.display.dateFormat, data.display.timeZone)}</a></span>
	{/if}
</div>

{#if hazards.length}
	<HazardWarning {hazards} note={o.hazardNote} class="mb-4" />
{/if}

{#if data.stocktake.missing && !readOnly}
	<Alert variant="destructive" class="mb-4">
		<TriangleAlert />
		<div class="flex flex-wrap items-center justify-between gap-3">
			<p>
				<strong>Missing.</strong> Not found in stocktake
				{#if data.stocktake.missing.stocktakeId}<a href="/admin/stocktake/{data.stocktake.missing.stocktakeId}" class="underline">{data.stocktake.missing.number}</a>{/if}
				on {formatDate(data.stocktake.missing.at, data.display.dateFormat, data.display.timeZone)}. It is still recorded at its last known location.
			</p>
			<Button size="sm" variant="outline" onclick={() => ((foundLocation = ''), (foundOpen = true))}>Mark as found</Button>
		</div>
	</Alert>
{/if}

{#if data.loan?.direction === 'out'}
	<Alert variant="warning" class="mb-4">
		<TriangleAlert />
		<p>
			<strong>On loan to {data.loan.partyName}</strong> (<a href="/admin/loans/{data.loan.id}" class="underline">{data.loan.loanNumber}</a>){data.loan.dueDate
				? `, due back ${formatDay(data.loan.dueDate, data.display.dateFormat)}`
				: ''}. It comes back to where it was when the loan is marked as returned.
		</p>
	</Alert>
{:else if data.loan?.direction === 'in'}
	<Alert class="mb-4">
		<p>
			<strong>Borrowed from {data.loan.partyName}</strong> (<a href="/admin/loans/{data.loan.id}" class="underline">{data.loan.loanNumber}</a>){data.loan.status === 'active'
				? data.loan.dueDate
					? `, due back ${formatDay(data.loan.dueDate, data.display.dateFormat)}`
					: ''
				: ', not arrived yet'}. It belongs to the lender, so it is not accessioned.{data.loan.creditLine ? ` Credit line: ${data.loan.creditLine}.` : ''}
		</p>
	</Alert>
{/if}

{#if o.visibility === 'restricted'}
	<Alert variant="warning" class="mb-4">
		<TriangleAlert />
		<p><strong>Restricted: {reason}.</strong> {o.restrictedNote ?? 'Check before showing or sharing this object.'}</p>
	</Alert>
{/if}
{#if o.status === 'deleted'}
	<Alert variant="destructive" class="mb-4"><TriangleAlert /><p>This object was deleted because it was entered in error. It is hidden from lists and counts. An Admin can restore it.</p></Alert>
{:else if o.status === 'exited'}
	<Alert class="mb-4">
		<p>
			<strong>Exited{exitReason ? `: ${exitReason}` : ''}.</strong>
			Left {o.exitDate ? formatDay(o.exitDate, data.display.dateFormat) : o.exitedAt ? formatDate(o.exitedAt, data.display.dateFormat, data.display.timeZone) : ''}{data.exitParty ? `, to ${data.exitParty.name}` : ''}{data.names.exitedBy ? `. Recorded by ${data.names.exitedBy}` : ''}.
			{#if o.exitAuthorisedBy}Authorised by {o.exitAuthorisedBy}.{/if}
			{o.exitNote ?? ''} The record is kept, read only.
		</p>
	</Alert>
{:else if exitInProgress}
	<Alert variant="warning" class="mb-4">
		<TriangleAlert />
		<p>
			<strong>Exit in progress{exitReason ? `: ${exitReason}` : ''}.</strong>
			{data.exitParty ? `Going to ${data.exitParty.name}. ` : ''}{o.exitDate ? `Leaving ${formatDay(o.exitDate, data.display.dateFormat)}. ` : ''}{#if o.exitAuthorisedBy}Authorised by {o.exitAuthorisedBy}. {/if}{o.exitNote ?? ''}
			Press <strong>Complete exit</strong> once it has left, or Cancel exit in the menu.
		</p>
	</Alert>
{:else if inEntry && o.decision === 'declined'}
	<Alert class="mb-4"><p>Declined. Press <strong>Return to owner</strong> to record giving it back (Object exit). Changed your mind? Use Undo decision in the menu.</p></Alert>
{:else if inEntry && o.decision === 'approved'}
	<Alert variant="success" class="mb-4"><p>Approved for the collection. Press <strong>Accession</strong> to give it an accession number.</p></Alert>
{/if}

<div class="mb-4 print:hidden"><LinkTabs value={data.tab} items={tabs} /></div>

{#if data.tab === 'media'}
	<MediaTab {data} {readOnly} />
{:else if data.tab === 'stories'}
	<StoriesTab {data} {readOnly} />
{:else if data.tab === 'attachments'}
	<AttachmentsTab {data} {readOnly} />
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
<ExitDialog
	bind:open={exitOpen}
	ids={[o.id]}
	reasons={data.lookups.exit_reason ?? []}
	defaultReasonId={inEntry && o.decision === 'declined' ? returnReasonId : null}
	defaultParty={inEntry && o.decision === 'declined' ? (data.entryParty?.name ?? '') : ''}
/>

<Dialog.Root bind:open={reverseOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Reverse the exit of {o.objectNumber}?</Dialog.Title>
			<Dialog.Description>Admin correction, or an object lent out coming back. It returns to the status it had before, with its parts. The exit stays in the history.</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/reverseExit" use:enhance={withToast({ onSuccess: () => (reverseOpen = false) })} class="grid gap-4">
			<div class="grid gap-2">
				<Label for="rev-reason">Why?</Label>
				<Input id="rev-reason" name="reason" required placeholder="For example: loan returned on 2027-03-01" />
			</div>
			<Dialog.Footer><Button type="submit">Reverse exit</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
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

<Dialog.Root bind:open={foundOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Mark as found</Dialog.Title>
			<Dialog.Description>The object is no longer Missing. If it was found somewhere other than its recorded location, choose where it is now and it moves there.</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/markFound" use:enhance={withToast({ onSuccess: () => (foundOpen = false) })} class="grid gap-3">
			<div class="grid gap-2">
				<Label for="foundLocation">Where it is now</Label>
				<LocationSelect id="foundLocation" locations={data.locations.filter((l) => !l.onLoan)} bind:value={foundLocation} placeholder="Where it is recorded now" />
			</div>
			<div class="grid gap-2">
				<Label for="foundNote">Note (optional)</Label>
				<Input id="foundNote" name="note" maxlength={500} placeholder="For example: found behind the cabinet" />
			</div>
			<div class="flex justify-end gap-2">
				<Button type="button" variant="outline" onclick={() => (foundOpen = false)}>Cancel</Button>
				<Button type="submit">Mark as found</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>
