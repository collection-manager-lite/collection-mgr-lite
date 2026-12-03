<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import DatePicker from '#lib/components/date-picker.svelte';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import LoanForm from '#lib/components/records/loan-form.svelte';
	import LoanObjectsDialog from '#lib/components/records/loan-objects-dialog.svelte';
	import LoanStatusBadge from '#lib/components/records/loan-status-badge.svelte';
	import LocationSelect from '#lib/components/records/location-select.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { formatDateTime, formatDay, formatMoney } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import { loanStatusText, partyRole } from '#lib/loans.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Printer from '@lucide/svelte/icons/printer';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import LoanDocuments from './loan-documents.svelte';

	let { data } = $props();
	const ln = $derived(data.loan);
	const out = $derived(ln.direction === 'out');
	const finished = $derived(ln.status === 'closed' || ln.status === 'cancelled');
	const objectsEditable = $derived(ln.status === 'requested' || ln.status === 'agreed');
	const day = (v: string | null) => (v ? formatDay(v, data.display.dateFormat) : '');
	const role = $derived(partyRole(ln.direction));

	type Row = (typeof data.objects)[number];
	const sel = new Selection();
	const rowIds = $derived(data.objects.map((r) => r.id));
	let addOpen = $state(false);
	let recordOpen = $state(false);
	let removing = $state(false);
	let busy = $state(false);

	// One dialog for every step, filled in for the step chosen.
	let stepOpen = $state(false);
	let step = $state<string>('agreed');
	let stepDate = $state('');
	let stepLocation = $state('');
	function openStep(to: string) {
		step = to;
		stepDate = data.today;
		stepLocation = to === 'active' && !out && data.display.intakeLocationId ? String(data.display.intakeLocationId) : '';
		stepOpen = true;
	}
	const stepLabel = (to: string) =>
		({ agreed: 'Mark as agreed', active: out ? 'Mark as out' : 'Mark as in', returned: 'Mark as returned', closed: 'Close loan', cancelled: 'Cancel loan' })[to] ?? to;
	const stepHelp = $derived(
		{
			agreed: 'Both sides have agreed the loan. You can still add or remove objects.',
			active: out
				? `The objects are leaving today or on the date below. Each one (with its parts) moves to the On loan location, and the place it came from is remembered for when it comes back.`
				: 'The borrowed objects have arrived. Choose where they are now; you can move them again later in the usual way.',
			returned: out
				? 'The objects are back. Each goes back to where it was before the loan, unless you choose one place for them all.'
				: 'The borrowed objects have gone back to the lender. Their records are kept, read only, as an Object exit (Return to owner).',
			closed: 'All the paperwork is done, such as the signed agreement and the condition report on return. The loan becomes read only.',
			cancelled: out
				? 'The loan is not going ahead. Nothing has moved, so the objects stay where they are. The loan is kept, read only.'
				: 'The loan is not going ahead. The borrowed objects recorded on it never arrived, so their records are marked Deleted. The loan is kept, read only.'
		}[step] ?? ''
	);

	// Record borrowed objects: one row per object.
	let newRows = $state([{ title: '', objectTypeId: '', description: '' }]);
	$effect(() => {
		if (recordOpen) newRows = [{ title: '', objectTypeId: '', description: '' }];
	});

	const columns = $derived<DataColumn<Row>[]>([
		...(objectsEditable ? [{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' }] : []),
		{ id: 'image', header: 'Image', srOnly: true, sortable: false, cellClass: 'w-14' },
		{ id: 'number', header: 'Number', value: (r: Row) => r.accessionSortKey ?? r.objectNumber, filter: 'text' as const, hideable: false },
		{ id: 'title', header: 'Title', value: (r: Row) => r.title, filter: 'text' as const, hideable: false, cellClass: 'max-w-72' },
		{ id: 'location', header: 'Location', value: (r: Row) => r.locationName ?? '', filter: 'text' as const, class: 'hidden md:table-cell' },
		...(out
			? [{ id: 'from', header: 'Goes back to', value: (r: Row) => r.previousLocationName ?? '', class: 'hidden lg:table-cell' }]
			: [{ id: 'visibility', header: 'Visibility', value: (r: Row) => r.visibility, class: 'hidden lg:table-cell' }]),
		{ id: 'insurance', header: 'Insurance valuation', value: (r: Row) => r.insurance?.amount ?? null, class: 'hidden lg:table-cell' }
	]);
	$effect(() => {
		const keep = new Set(rowIds);
		if (sel.ids.some((id) => !keep.has(id))) sel.ids = sel.ids.filter((id) => keep.has(id));
	});

	const actionLabel: Record<string, string> = {
		create: 'Loan created',
		update: 'Details changed',
		status: 'Status changed',
		'add-objects': 'Objects added',
		'remove-objects': 'Objects removed',
		'print-agreement': 'Agreement printed'
	};
	function describe(h: (typeof data.history)[number]) {
		const c = (h.changes ?? {}) as Record<string, { before: unknown; after: unknown }>;
		if (h.action === 'status' && c.status) return `${loanStatusText(ln.direction, String(c.status.before))} to ${loanStatusText(ln.direction, String(c.status.after))}`;
		if (h.action === 'add-objects' || h.action === 'remove-objects') {
			const v = (c.objects?.after ?? c.objects?.before) as unknown[] | null;
			return v ? `${v.length} object${v.length === 1 ? '' : 's'}` : '';
		}
		if (h.action === 'update') return Object.keys(c).join(', ');
		return '';
	}
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all" />
	{/if}
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />
	{:else if id === 'image'}<Thumb mediaId={r.primaryMediaId} class="size-10" />
	{:else if id === 'number'}
		<a href="/admin/objects/{r.objectNumber}" class="hover:underline">
			{#if r.accessionNumber}<span class="block font-mono">{r.accessionNumber}</span>{/if}
			<span class="block text-xs {r.accessionNumber ? 'text-muted-foreground' : 'font-medium'}">{r.objectNumber}</span>
		</a>
	{:else if id === 'title'}
		<a href="/admin/objects/{r.objectNumber}" class="font-medium hover:underline">{r.title}</a>
		{#if r.parentId}<span class="text-xs text-muted-foreground"> Part</span>{/if}
		{#if r.status === 'exited'}<StatusBadge status={r.status} />{/if}
	{:else if id === 'location'}{r.locationName ?? ''}
	{:else if id === 'from'}{r.previousLocationName ?? ''}
	{:else if id === 'visibility'}<VisibilityBadge value={r.visibility} />
	{:else if id === 'insurance'}{r.insurance ? formatMoney(Number(r.insurance.amount), r.insurance.currency) : ''}
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="divide-y">
		{#each rows as r (r.id)}
			<li class="flex items-center gap-3 px-4 py-3">
				{#if objectsEditable}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.objectNumber}" />{/if}
				<Thumb mediaId={r.primaryMediaId} class="size-12" />
				<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
					<span class="block truncate font-medium">{r.title}</span>
					<span class="block text-sm text-muted-foreground">{r.accessionNumber ?? r.objectNumber}{r.locationName ? ` · ${r.locationName}` : ''}</span>
				</a>
			</li>
		{/each}
	</ul>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: `/admin/loans?tab=${ln.direction}`, label: 'Loans' }, { label: ln.loanNumber }]} />
<PageHeader
	title="{out ? 'Loan out' : 'Loan in'} {ln.loanNumber}"
	description="{out ? 'Lent to' : 'Borrowed from'} {data.party.name}{ln.purpose ? ` for ${ln.purpose}` : ''}."
	helpTopic="loans"
>
	{#snippet actions()}
		<Button variant="outline" href="/admin/loans/{ln.id}/agreement"><Printer /> Print agreement</Button>
		{#each data.next.filter((s) => s !== 'cancelled') as s (s)}
			<Button onclick={() => openStep(s)}>{stepLabel(s)}</Button>
		{/each}
	{/snippet}
</PageHeader>

<div class="-mt-4 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
	<LoanStatusBadge direction={ln.direction} status={ln.status} />
	<span>{role} <a href="/admin/contacts/{data.party.id}" class="font-semibold hover:underline">{data.party.name}</a></span>
	{#if ln.startDate}<span>{out ? 'Goes out' : 'Arrives'} <span class="font-semibold">{day(ln.startDate)}</span></span>{/if}
	{#if ln.dueDate}<span>Due back <span class="font-semibold">{day(ln.dueDate)}</span></span>{/if}
	{#if data.due === 'overdue'}<Badge variant="destructive">Overdue</Badge>{:else if data.due === 'soon'}<Badge variant="warning">Due soon</Badge>{/if}
	{#if ln.insuranceValue !== null && ln.insuranceCurrency}<span>Insured for <span class="font-semibold">{formatMoney(ln.insuranceValue, ln.insuranceCurrency)}</span></span>{/if}
</div>

{#if data.due === 'overdue'}
	<Alert variant="destructive" class="mb-4"><TriangleAlert /><p>This loan was due back on {day(ln.dueDate)}. Contact the {role.toLowerCase()} or change the due back date in Details.</p></Alert>
{:else if ln.status === 'requested'}
	<Alert class="mb-4"><p>Requested. {out ? 'Add the objects being asked for' : 'Record the objects you are borrowing'}, print the agreement for signing, then mark the loan as agreed (or straight as {out ? 'out' : 'in'}).</p></Alert>
{:else if ln.status === 'agreed'}
	<Alert variant="success" class="mb-4"><p>Agreed on {day(ln.agreedOn)}. Press <strong>{stepLabel('active')}</strong> when the objects {out ? 'leave' : 'arrive'}.</p></Alert>
{:else if ln.status === 'active'}
	<Alert class="mb-4"><p>{out ? 'Out' : 'In'} since {day(ln.activeOn)}. Press <strong>Mark as returned</strong> when the objects {out ? 'come back' : 'go back to the lender'}.</p></Alert>
{:else if ln.status === 'returned'}
	<Alert class="mb-4"><p>Returned on {day(ln.returnedOn)}. Attach the condition report and anything else, then <strong>Close loan</strong>.</p></Alert>
{:else if ln.status === 'closed'}
	<Alert class="mb-4"><p>Closed on {day(ln.closedOn)}. The loan is kept, read only.</p></Alert>
{:else if ln.status === 'cancelled'}
	<Alert class="mb-4"><p>Cancelled on {day(ln.cancelledOn)}. The loan is kept, read only.</p></Alert>
{/if}

<div class="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] xl:items-start">
	<section class="rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Details</h2>
		<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="mt-4 grid gap-4">
			<fieldset disabled={finished} class="grid gap-4">
				{#key ln.updatedAt}
					<LoanForm direction={ln.direction} contacts={data.contacts} currency={data.display.currency} value={ln} />
				{/key}
			</fieldset>
			{#if !finished}
				<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
					{#if data.next.includes('cancelled')}
						<Button variant="ghost" class="text-destructive" onclick={() => openStep('cancelled')}>Cancel loan</Button>
					{:else}<span></span>{/if}
					<Button type="submit" disabled={busy}>Save</Button>
				</div>
			{/if}
		</form>
		{#if !finished && data.insurance.totals.length}
			<form method="POST" action="?/fillInsurance" use:enhance={withToast()} class="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 p-3 text-sm">
				<span>
					Latest insurance valuations add up to
					<strong>{data.insurance.totals.map((t) => formatMoney(t.total, t.currency)).join(' + ')}</strong>{data.insurance.missing
						? ` (${data.insurance.missing} object${data.insurance.missing === 1 ? ' has' : 's have'} none)`
						: ''}.
				</span>
				<Button type="submit" variant="outline" size="sm" disabled={data.insurance.totals.length > 1}>Fill from valuations</Button>
			</form>
		{/if}
	</section>

	<div class="grid min-w-0 grid-cols-1 gap-6">
		<section class="rounded-xl border bg-card shadow-xs">
			<div class="flex flex-wrap items-center justify-between gap-2 border-b p-4">
				<div>
					<h2 class="text-lg font-semibold">Objects ({data.objects.length})</h2>
					<p class="text-xs text-muted-foreground">
						{#if objectsEditable}Parts go with their whole. Objects can be added or removed until the loan is {out ? 'out' : 'in'}.
						{:else}The list is fixed once the loan is {out ? 'out' : 'in'}.{/if}
					</p>
				</div>
				{#if objectsEditable}
					{#if out}<Button onclick={() => (addOpen = true)}><Plus /> Add objects</Button>
					{:else}<Button onclick={() => (recordOpen = true)}><Plus /> Record borrowed objects</Button>{/if}
				{/if}
			</div>
			{#if sel.count > 0 && objectsEditable}
				<form
					method="POST"
					action="?/remove"
					use:enhance={withToast({ setBusy: (b) => (removing = b), onSuccess: () => sel.clear() })}
					class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm"
				>
					{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
					<span class="font-medium">{sel.count} selected</span>
					<Button type="submit" variant="outline" size="sm" disabled={removing}>Remove from loan</Button>
					<Button type="button" variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
					{#if !out}<span class="text-xs text-muted-foreground">Removed borrowed objects never arrived, so their records are marked Deleted.</span>{/if}
				</form>
			{/if}
			<DataTable id="loan-objects-{ln.direction}" {columns} rows={data.objects} rowKey={(r) => r.id} {cell} {head} {mobile} noun="objects">
				{#snippet empty()}
					<EmptyState title="No objects on this loan yet">
						{#snippet children()}{out
								? 'Add the objects being lent. Search by number or title and add several at once.'
								: 'Record each object you are borrowing. Each gets an object number so you can track it, move it and photograph it.'}{/snippet}
						{#snippet actions()}
							{#if objectsEditable}
								{#if out}<Button onclick={() => (addOpen = true)}><Plus /> Add objects</Button>
								{:else}<Button onclick={() => (recordOpen = true)}><Plus /> Record borrowed objects</Button>{/if}
							{/if}
						{/snippet}
					</EmptyState>
				{/snippet}
			</DataTable>
		</section>

		<LoanDocuments {data} readOnly={ln.status === 'cancelled'} />

		<section class="rounded-xl border bg-card shadow-xs">
			<h2 class="border-b p-4 text-lg font-semibold">History</h2>
			<ul class="divide-y text-sm">
				{#each data.history as h (h.id)}
					<li class="flex flex-wrap gap-x-3 gap-y-1 px-4 py-2.5">
						<span class="text-muted-foreground">{formatDateTime(h.at, data.display.dateFormat, data.display.timeZone)}</span>
						<span class="font-medium">{actionLabel[h.action] ?? h.action}</span>
						<span>{describe(h)}</span>
						{#if h.note}<span class="text-muted-foreground">{h.note}</span>{/if}
						<span class="ml-auto text-muted-foreground">{[h.firstName, h.lastName].filter(Boolean).join(' ')}</span>
					</li>
				{/each}
			</ul>
		</section>
	</div>
</div>

{#if out}<LoanObjectsDialog bind:open={addOpen} loanId={ln.id} loanNumber={ln.loanNumber} />{/if}

<Dialog.Root bind:open={recordOpen}>
	<Dialog.Content class="sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Record borrowed objects</Dialog.Title>
			<Dialog.Description>
				One row per object. Each gets an object number and is recorded as received from {data.party.name}, waiting in Intake until you mark the loan as
				in. Borrowed objects are not offered to your collection, so they stay out of Object entry.
			</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/record" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => (recordOpen = false) })} class="grid gap-3">
			{#each newRows as row, i (i)}
				<div class="grid gap-2 rounded-lg border p-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
					<Input name="title" bind:value={row.title} placeholder="Title, for example: Portrait of a woman" aria-label="Title of object {i + 1}" required={i === 0} />
					<NativeSelect class="w-full" name="objectTypeId" bind:value={row.objectTypeId} aria-label="Type of object {i + 1}">
						<option value="">Type (optional)</option>
						{#each data.objectTypes as t (t.id)}<option value={String(t.id)}>{t.label}</option>{/each}
					</NativeSelect>
					<Input name="description" bind:value={row.description} placeholder="Short description or lender's reference (optional)" class="sm:col-span-2" aria-label="Description of object {i + 1}" />
				</div>
			{/each}
			<div class="flex flex-wrap justify-between gap-2">
				<Button variant="outline" onclick={() => (newRows = [...newRows, { title: '', objectTypeId: '', description: '' }])}><Plus /> Another object</Button>
				<Button type="submit" disabled={busy}>Record {newRows.filter((r) => r.title.trim()).length || ''} object{newRows.filter((r) => r.title.trim()).length === 1 ? '' : 's'}</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={stepOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{stepLabel(step)}</Dialog.Title>
			<Dialog.Description>{stepHelp}</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/status" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => (stepOpen = false) })} class="grid gap-4">
			<input type="hidden" name="to" value={step} />
			<div class="grid gap-2">
				<Label for="step-date">Date</Label>
				<DatePicker id="step-date" name="date" bind:value={stepDate} required {...page.data.dates} />
			</div>
			{#if step === 'active' && !out}
				<div class="grid gap-2">
					<Label for="step-loc">Where are the borrowed objects now?</Label>
					<LocationSelect id="step-loc" locations={data.locations} bind:value={stepLocation} required placeholder="Choose a location" />
				</div>
			{:else if step === 'returned' && out}
				<div class="grid gap-2">
					<Label for="step-loc">Where do the objects go back to?</Label>
					<LocationSelect id="step-loc" locations={data.locations} bind:value={stepLocation} placeholder="Back to where each one was before the loan" />
				</div>
			{/if}
			<div class="grid gap-2">
				<Label for="step-note">Note</Label>
				<Textarea id="step-note" name="note" rows={2} placeholder={step === 'returned' ? 'For example: condition checked on return, no change' : 'Optional'} />
			</div>
			<Dialog.Footer>
				<Button type="submit" variant={step === 'cancelled' ? 'destructive' : 'default'} disabled={busy}>{stepLabel(step)}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
