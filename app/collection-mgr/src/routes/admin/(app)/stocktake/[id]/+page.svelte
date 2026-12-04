<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import StocktakeStatusBadge from '#lib/components/records/stocktake-status-badge.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import { clockIsOff, METHOD_LABELS, progressPercent, waitedTooLong } from '#lib/stocktake.ts';
	import Smartphone from '@lucide/svelte/icons/smartphone';
	import Check from '@lucide/svelte/icons/check';
	import Download from '@lucide/svelte/icons/download';
	import Printer from '@lucide/svelte/icons/printer';
	import ScanLine from '@lucide/svelte/icons/scan-line';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { onMount } from 'svelte';

	let { data } = $props();
	const s = $derived(data.stocktake);
	const open = $derived(s.status === 'open');
	const finished = $derived(s.status === 'finished');
	const t = $derived(data.totals);
	const when = (v: Date | string | null) => (v ? formatDateTime(v, data.display.dateFormat, data.display.timeZone) : '');

	type Row = (typeof data.items)[number];
	type Tab = 'pending' | 'found' | 'misplaced' | 'unknown' | 'late' | 'all';
	let tab = $state<Tab>(
		data.stocktake.status === 'open'
			? 'pending'
			: data.totals.toReview
				? 'misplaced'
				: data.totals.pending
					? 'pending'
					: 'found'
	);
	const listed = $derived(data.items.filter((i) => i.result));
	const rows = $derived(
		tab === 'pending'
			? listed.filter((i) => i.result === 'pending' || i.result === 'missing')
			: tab === 'found'
				? listed.filter((i) => i.result === 'found')
				: tab === 'misplaced'
					? listed.filter((i) => i.result === 'misplaced')
					: listed
	);
	const sel = new Selection();
	const rowIds = $derived(rows.map((r) => r.objectId));
	$effect(() => {
		const keep = new Set(rowIds);
		if (sel.ids.some((id) => !keep.has(id))) sel.ids = sel.ids.filter((id) => keep.has(id));
	});
	const selectable = $derived(open || (finished && tab === 'misplaced'));
	let foundIn = $state(String(data.stocktake.locationId));
	let busy = $state(false);
	let finishOpen = $state(false);
	let cancelOpen = $state(false);
	// Phones still holding scans: Finish warns about them, because scans sent afterwards are not counted.
	const holding = $derived(data.devices.filter((d) => d.waiting > 0));
	const ago = (v: Date | string) => {
		const mins = Math.round((Date.now() - new Date(v).getTime()) / 60000);
		return mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : mins < 48 * 60 ? `${Math.round(mins / 60)} h ago` : when(v);
	};

	// Everyone's progress: refresh while the stocktake is in progress and the page is visible.
	onMount(() => {
		const timer = setInterval(
			() => {
				if (data.stocktake.status === 'open' && document.visibilityState === 'visible' && !finishOpen && !cancelOpen && !busy) invalidateAll();
			},
			Math.max(5, data.refreshSeconds) * 1000
		);
		return () => clearInterval(timer);
	});

	const resultBadge = (r: Row) =>
		r.result === 'found'
			? { label: 'Found', variant: 'success' as const }
			: r.result === 'misplaced'
				? { label: r.review === 'moved' ? 'Moved' : r.review === 'left' ? 'Left as recorded' : 'Misplaced', variant: r.review ? ('secondary' as const) : ('warning' as const) }
				: r.result === 'missing'
					? { label: 'Missing', variant: 'destructive' as const }
					: { label: 'Not found yet', variant: 'outline' as const };

	const columns = $derived<DataColumn<Row>[]>([
		...(selectable ? [{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, cellClass: 'w-10' }] : []),
		{ id: 'image', header: 'Image', srOnly: true, sortable: false, cellClass: 'w-14' },
		{ id: 'number', header: 'Number', value: (r: Row) => r.accessionSortKey ?? r.objectNumber, filter: 'text' as const, hideable: false },
		{ id: 'title', header: 'Title', value: (r: Row) => r.title, filter: 'text' as const, hideable: false, cellClass: 'max-w-72' },
		{ id: 'result', header: 'Result', value: (r: Row) => resultBadge(r).label, filter: 'select' as const, options: ['Found', 'Misplaced', 'Moved', 'Left as recorded', 'Not found yet', 'Missing'].map((x) => ({ value: x, label: x })) },
		{ id: 'recorded', header: 'Recorded location', value: (r: Row) => r.currentLocation ?? '', filter: 'text' as const, class: 'hidden md:table-cell', cellClass: 'max-w-60' },
		{ id: 'foundIn', header: 'Found in', value: (r: Row) => r.foundLocation ?? '', filter: 'text' as const, class: 'hidden lg:table-cell', cellClass: 'max-w-60' },
		{ id: 'by', header: 'Found by', value: (r: Row) => r.foundByName ?? '', filter: 'text' as const, class: 'hidden xl:table-cell' },
		{ id: 'condition', header: 'Condition and note', value: (r: Row) => [r.conditionLabel, r.note].filter(Boolean).join(' '), class: 'hidden xl:table-cell', cellClass: 'max-w-60' },
		...(open ? [{ id: 'tick', header: 'Found', srOnly: true, sortable: false, cellClass: 'text-right' }] : [])
	]);

	const actionLabel: Record<string, string> = {
		create: 'Started',
		status: 'Status changed',
		update: 'Details changed',
		export: 'Exported as CSV',
		print: 'Report printed',
		'update-locations': 'Locations updated',
		'leave-as-recorded': 'Left as recorded'
	};
</script>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all" />
	{/if}
{/snippet}

{#snippet tickButton(r: Row)}
	<form method="POST" action="?/tick" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="inline">
		<input type="hidden" name="ids" value={r.objectId} />
		<input type="hidden" name="locationId" value={foundIn} />
		{#if r.foundAt}
			<input type="hidden" name="to" value="not_found" />
			<Button type="submit" variant="ghost" size="sm" disabled={busy} title="Take the tick off {r.objectNumber}">Undo</Button>
		{:else}
			<input type="hidden" name="to" value="found" />
			<Button type="submit" variant="outline" size="sm" disabled={busy} aria-label="Mark {r.objectNumber} as found"><Check /> Found</Button>
		{/if}
	</form>
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.objectId)} onCheckedChange={(v) => sel.toggle(r.objectId, !!v)} aria-label="Select {r.objectNumber}" />
	{:else if id === 'image'}<Thumb mediaId={r.primaryMediaId} class="size-10" />
	{:else if id === 'number'}
		<a href="/admin/objects/{r.objectNumber}" class="hover:underline">
			{#if r.accessionNumber}<span class="block font-mono">{r.accessionNumber}</span>{/if}
			<span class="block text-xs {r.accessionNumber ? 'text-muted-foreground' : 'font-medium'}">{r.objectNumber}</span>
		</a>
	{:else if id === 'title'}
		<a href="/admin/objects/{r.objectNumber}" class="font-medium hover:underline">{r.title}</a>
		{#if r.parentId}<span class="text-xs text-muted-foreground"> Part</span>{/if}
		{#if !r.expected}<Badge variant="outline" title="Not recorded in this location when the stocktake started">Not on list</Badge>{/if}
		{#if r.status === 'exited' || r.status === 'deleted'}<StatusBadge status={r.status} />{/if}
	{:else if id === 'result'}
		{@const b = resultBadge(r)}
		<Badge variant={b.variant}>{b.label}</Badge>
	{:else if id === 'recorded'}<span class="block truncate" title={r.currentLocation}>{r.currentLocation ?? ''}</span>
	{:else if id === 'foundIn'}<span class="block truncate" title={r.foundLocation}>{r.foundLocation ?? ''}</span>
	{:else if id === 'by'}
		{#if r.foundByName}<span class="block">{r.foundByName}</span><span class="block text-xs text-muted-foreground">{when(r.foundAt)}{r.method ? ` · ${METHOD_LABELS[r.method]}` : ''}</span>{/if}
	{:else if id === 'condition'}
		{#if r.conditionLabel}<span class="block font-medium">{r.conditionLabel}</span>{/if}
		{#if r.note}<span class="block truncate text-xs text-muted-foreground" title={r.note}>{r.note}</span>{/if}
	{:else if id === 'tick'}{@render tickButton(r)}
	{/if}
{/snippet}

{#snippet mobile(list: Row[])}
	<ul class="divide-y">
		{#each list as r (r.objectId)}
			{@const b = resultBadge(r)}
			<li class="flex items-center gap-3 px-4 py-3">
				{#if selectable}<Checkbox checked={sel.has(r.objectId)} onCheckedChange={(v) => sel.toggle(r.objectId, !!v)} aria-label="Select {r.objectNumber}" />{/if}
				<Thumb mediaId={r.primaryMediaId} class="size-12" />
				<a href="/admin/objects/{r.objectNumber}" class="min-w-0 flex-1">
					<span class="block truncate font-medium">{r.title}</span>
					<span class="block truncate text-sm text-muted-foreground">{r.accessionNumber ?? r.objectNumber}{r.currentLocation ? ` · ${r.currentLocation}` : ''}</span>
					<Badge variant={b.variant} class="mt-1">{b.label}</Badge>
				</a>
				{#if open}{@render tickButton(r)}{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/stocktake', label: 'Stocktake' }, { label: s.stocktakeNumber }]} />
<PageHeader title="Stocktake {s.stocktakeNumber}" description="{data.locationPath}{s.includeSublocations ? ' and its sub-locations' : ' only'}{s.name ? `: ${s.name}` : ''}." helpTopic="stocktake-record">
	{#snippet actions()}
		{#if open}<Button href="/admin/stocktake/{s.id}/scan"><ScanLine /> Scan with phone</Button>{/if}
		<Button variant="outline" href="/admin/stocktake/{s.id}/export" data-sveltekit-reload><Download /> CSV</Button>
		<Button variant="outline" href="/admin/stocktake/{s.id}/print"><Printer /> Print or PDF</Button>
		{#if open}<Button variant="outline" onclick={() => invalidateAll().finally(() => (finishOpen = true))}>Finish stocktake</Button>{/if}
	{/snippet}
</PageHeader>

<div class="-mt-4 mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
	<StocktakeStatusBadge status={s.status} />
	<span>Started <span class="font-semibold">{when(s.startedAt)}</span>{data.startedByName ? ` by ${data.startedByName}` : ''}</span>
	{#if s.finishedAt}<span>Finished <span class="font-semibold">{when(s.finishedAt)}</span>{data.finishedByName ? ` by ${data.finishedByName}` : ''}</span>{/if}
	{#if s.cancelledAt}<span>Cancelled <span class="font-semibold">{when(s.cancelledAt)}</span>{data.finishedByName ? ` by ${data.finishedByName}` : ''}</span>{/if}
	{#if data.people.length}<span>Recorded by {data.people.map((p) => `${p.name} (${p.events})`).join(', ')}</span>{/if}
</div>

{#if open}
	<Alert class="mb-4">
		<p>
			In progress. Scan labels with <a href="/admin/stocktake/{s.id}/scan" class="font-medium underline">your phone</a> or press <strong>Found</strong> beside each object below.
			Several people can work at once; this page refreshes every {data.refreshSeconds} seconds. Press <strong>Finish stocktake</strong> when everyone is done.
		</p>
	</Alert>
{:else if finished && t.toReview}
	<Alert variant="warning" class="mb-4">
		<TriangleAlert />
		<p>{t.toReview} misplaced object{t.toReview === 1 ? '' : 's'} to review. Select them in the Misplaced tab, then move them to where they were found or leave them as recorded.</p>
	</Alert>
{:else if finished}
	<Alert variant="success" class="mb-4"><p>Finished. The stocktake is kept, read only.{t.pending && data.markMissing ? ' Objects not found are marked Missing on their records.' : ''}</p></Alert>
{:else}
	<Alert class="mb-4"><p>Cancelled. Nothing changed on any object. The stocktake is kept, read only.</p></Alert>
{/if}

<div class="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
	<div class="col-span-2 rounded-xl border bg-card p-4 shadow-xs lg:col-span-1">
		<p class="text-sm text-muted-foreground">Found</p>
		<p class="text-2xl font-bold tabular-nums">{t.found} <span class="text-base font-normal text-muted-foreground">of {t.expected}</span></p>
		<div class="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={progressPercent(t.found, t.expected)} aria-valuemin={0} aria-valuemax={100} aria-label="Progress">
			<div class="h-full bg-primary transition-all" style="width: {progressPercent(t.found, t.expected)}%"></div>
		</div>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">{finished ? 'Missing' : 'Not found yet'}</p>
		<p class="text-2xl font-bold tabular-nums {finished && t.pending ? 'text-destructive' : ''}">{t.pending}</p>
	</div>
	<div class="rounded-xl border bg-card p-4 shadow-xs">
		<p class="text-sm text-muted-foreground">Misplaced</p>
		<p class="text-2xl font-bold tabular-nums {t.toReview ? 'text-warning' : ''}">{t.misplaced}</p>
		{#if t.misplaced}<p class="text-xs text-muted-foreground">{t.toReview} to review</p>{/if}
	</div>
	<div class="col-span-2 rounded-xl border bg-card p-4 shadow-xs lg:col-span-1">
		<p class="text-sm text-muted-foreground">Unknown codes</p>
		<p class="text-2xl font-bold tabular-nums">{t.unknown}</p>
	</div>
</div>

<div class="grid gap-6 2xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:items-start">
	<section class="min-w-0 rounded-xl border bg-card shadow-xs">
		<div class="flex flex-wrap items-end justify-between gap-3 border-b px-4 pt-3">
			<Tabs.Root value={tab} onValueChange={(v) => (tab = v as Tab)}>
				<Tabs.List variant="line" class="max-w-full justify-start overflow-x-auto overflow-y-hidden">
					<Tabs.Trigger value="pending">{finished ? 'Missing' : 'To find'} ({t.pending})</Tabs.Trigger>
					<Tabs.Trigger value="found">Found ({t.inPlace})</Tabs.Trigger>
					<Tabs.Trigger value="misplaced">Misplaced ({t.misplaced})</Tabs.Trigger>
					<Tabs.Trigger value="unknown">Unknown codes ({t.unknown})</Tabs.Trigger>
					{#if data.late.length}<Tabs.Trigger value="late">Arrived late ({data.late.length})</Tabs.Trigger>{/if}
					<Tabs.Trigger value="all">All ({listed.length})</Tabs.Trigger>
				</Tabs.List>
			</Tabs.Root>
			{#if open && tab !== 'unknown' && tab !== 'late'}
				<div class="mb-2 flex items-center gap-2">
					<Label for="foundIn" class="text-sm whitespace-nowrap text-muted-foreground">Found in</Label>
					<NativeSelect id="foundIn" bind:value={foundIn} class="max-w-60">
						{#each data.scope as l (l.id)}<option value={String(l.id)}>{l.path}</option>{/each}
					</NativeSelect>
				</div>
			{/if}
		</div>

		{#if sel.count > 0 && selectable && tab !== 'unknown' && tab !== 'late'}
			<div class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm">
				<span class="font-medium">{sel.count} selected</span>
				{#if open}
					<form method="POST" action="?/tick" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => sel.clear() })} class="contents">
						{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
						<input type="hidden" name="locationId" value={foundIn} />
						<input type="hidden" name="to" value="found" />
						<Button type="submit" size="sm" disabled={busy}><Check /> Mark as found</Button>
					</form>
					<form method="POST" action="?/tick" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => sel.clear() })} class="contents">
						{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
						<input type="hidden" name="to" value="not_found" />
						<Button type="submit" variant="outline" size="sm" disabled={busy}>Not found after all</Button>
					</form>
				{/if}
				{#if tab === 'misplaced'}
					<form method="POST" action="?/review" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => sel.clear() })} class="contents">
						{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
						<input type="hidden" name="decision" value="moved" />
						<Button type="submit" size="sm" disabled={busy}>Update location</Button>
					</form>
					<form method="POST" action="?/review" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => sel.clear() })} class="contents">
						{#each sel.ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
						<input type="hidden" name="decision" value="left" />
						<Button type="submit" variant="outline" size="sm" disabled={busy}>Leave as recorded</Button>
					</form>
				{/if}
				<Button type="button" variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
				{#if tab === 'misplaced'}<span class="text-xs text-muted-foreground">Update location moves each object to where it was found and writes its movement history.</span>{/if}
			</div>
		{/if}

		{#if tab === 'late'}
			<ul class="divide-y text-sm">
				{#each data.late as l (l.id)}
					<li class="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
						<div class="min-w-0 flex-1">
							{#if l.objectNumber}
								<a href="/admin/objects/{l.objectNumber}" class="font-medium hover:underline">{l.title}</a>
								<span class="font-mono text-xs text-muted-foreground">{l.objectNumber}</span>
							{:else}
								<span class="font-mono font-medium">{l.code}</span> <span class="text-muted-foreground">(no object has this code)</span>
							{/if}
							<p class="text-xs text-muted-foreground">
								{l.action === 'not_found' ? 'Tick taken off' : 'Found'}{l.locationName ? ` in ${l.locationName}` : ''}, {when(l.happenedAt)}{l.name ? ` by ${l.name}` : ''}; arrived {when(l.receivedAt)}
							</p>
						</div>
						{#if l.missingHere && l.objectId && l.action === 'found'}
							<form method="POST" action="?/markFound" use:enhance={withToast({ setBusy: (b) => (busy = b) })}>
								<input type="hidden" name="objectId" value={l.objectId} />
								{#if l.locationId}<input type="hidden" name="locationId" value={l.locationId} />{/if}
								<Button type="submit" size="sm" variant="outline" disabled={busy}><Check /> Mark as found{l.locationName ? ` in ${l.locationName}` : ''}</Button>
							</form>
						{:else if l.missingHere === false && l.objectId && l.action === 'found'}
							<Badge variant="secondary">Not Missing</Badge>
						{/if}
					</li>
				{/each}
			</ul>
			<p class="border-t px-4 py-3 text-xs text-muted-foreground">
				These scans reached the server after the stocktake {finished ? 'finished' : 'was cancelled'}, usually from a phone that was offline, so they are not in the totals. If an object marked Missing was really there, press Mark as found to clear its Missing badge and move it to where it was scanned.
			</p>
		{:else if tab === 'unknown'}
			{#if data.unknown.length}
				<ul class="divide-y text-sm">
					{#each data.unknown as u (u.code)}
						<li class="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3">
							<span class="font-mono font-medium">{u.code}</span>
							<span class="text-muted-foreground">scanned {u.times} time{u.times === 1 ? '' : 's'}, last {when(u.last_at)}{u.last_by ? ` by ${u.last_by}` : ''}</span>
						</li>
					{/each}
				</ul>
				<p class="border-t px-4 py-3 text-xs text-muted-foreground">These codes matched no object. Check the label: it may be an old number, another organisation's label, or an object not yet recorded in Object entry.</p>
			{:else}
				<EmptyState title="No unknown codes">{#snippet children()}Every code scanned matched an object.{/snippet}</EmptyState>
			{/if}
		{:else}
			<DataTable id="stocktake-items" {columns} {rows} rowKey={(r) => r.objectId} {cell} {head} {mobile} noun="objects">
				{#snippet empty()}
					<EmptyState
						title={tab === 'pending' ? (finished ? 'Nothing missing' : 'Everything has been found') : tab === 'found' ? 'Nothing found yet' : tab === 'misplaced' ? 'Nothing misplaced' : 'No objects'}
					>
						{#snippet children()}{tab === 'pending'
								? finished
									? 'Every object on the list was found.'
									: data.totals.expected
										? 'Every object on the list is marked as found. Finish the stocktake when everyone is done.'
										: 'No objects were recorded in this location when the stocktake started. Objects you scan here are still recorded and flagged as misplaced.'
								: tab === 'found'
									? 'Objects found in their recorded place appear here as people scan or tick them.'
									: tab === 'misplaced'
										? 'Objects found away from their recorded location appear here for review.'
										: 'This stocktake has no objects.'}{/snippet}
					</EmptyState>
				{/snippet}
			</DataTable>
		{/if}
	</section>

	<aside class="grid gap-6 lg:grid-cols-2 2xl:grid-cols-1">
		{#if data.devices.length}
			<section class="rounded-xl border bg-card shadow-xs">
				<h2 class="border-b p-4 text-lg font-semibold">Phones</h2>
				<ul class="divide-y text-sm">
					{#each data.devices as d (d.deviceId + d.name)}
						<li class="flex items-start gap-3 px-4 py-2.5">
							<Smartphone class="mt-0.5 size-4 shrink-0 text-muted-foreground" />
							<div class="min-w-0 flex-1">
								<p class="flex flex-wrap justify-between gap-x-2"><span class="font-medium">{d.name}</span><span class="text-muted-foreground">{d.phone}</span></p>
								<p class="text-xs text-muted-foreground">
									Last seen {ago(d.lastSeenAt)}{#if clockIsOff(d.clockOffsetMs, data.clockWarnMinutes)}; clock {Math.round(Math.abs(d.clockOffsetMs ?? 0) / 60000)} min {(d.clockOffsetMs ?? 0) > 0 ? 'fast' : 'slow'}{/if}
								</p>
							</div>
							{#if d.waiting}
								<Badge variant={waitedTooLong(d.oldestWaitingAt ? new Date(d.oldestWaitingAt).toISOString() : null, data.waitingWarnHours) ? 'destructive' : 'warning'}>{d.waiting} waiting</Badge>
							{:else}
								<Badge variant="success">All sent</Badge>
							{/if}
						</li>
					{/each}
				</ul>
				<p class="border-t px-4 py-2.5 text-xs text-muted-foreground">Each phone checks in when it saves scans. Waiting scans are still on the phone, usually because it is offline.</p>
			</section>
		{/if}
		{#if s.status !== 'cancelled'}
			<section class="rounded-xl border bg-card p-4 shadow-xs">
				<h2 class="mb-3 text-lg font-semibold">Details</h2>
				<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-3">
					<div class="grid gap-2">
						<Label for="name">Name</Label>
						<Input id="name" name="name" value={s.name ?? ''} maxlength={200} />
					</div>
					<div class="grid gap-2">
						<Label for="notes">Notes</Label>
						<Textarea id="notes" name="notes" value={s.notes ?? ''} rows={3} maxlength={5000} />
					</div>
					<div class="flex justify-between gap-2">
						{#if open}<Button type="button" variant="ghost" class="text-destructive" onclick={() => (cancelOpen = true)}>Cancel stocktake</Button>{:else}<span></span>{/if}
						<Button type="submit" variant="outline" disabled={busy}>Save</Button>
					</div>
				</form>
			</section>
		{/if}
		<section class="rounded-xl border bg-card shadow-xs">
			<h2 class="border-b p-4 text-lg font-semibold">History</h2>
			<ul class="divide-y text-sm">
				{#each data.history as h (h.id)}
					<li class="grid gap-0.5 px-4 py-2.5">
						<span class="flex justify-between gap-2"><span class="font-medium">{actionLabel[h.action] ?? h.action}</span><span class="text-muted-foreground">{[h.firstName, h.lastName].filter(Boolean).join(' ')}</span></span>
						<span class="text-xs text-muted-foreground">{when(h.at)}{h.note ? ` · ${h.note}` : ''}</span>
					</li>
				{/each}
			</ul>
		</section>
	</aside>
</div>

<Dialog.Root bind:open={finishOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Finish stocktake {s.stocktakeNumber}?</Dialog.Title>
			<Dialog.Description>Check that everyone has finished and their phones have sent their scans. After this the stocktake is read only, apart from reviewing misplaced objects.</Dialog.Description>
		</Dialog.Header>
		{#if holding.length}
			<Alert variant="warning">
				<TriangleAlert />
				<div class="grid gap-1">
					<p class="font-medium">{holding.length === 1 ? 'A phone still holds' : `${holding.length} phones still hold`} scans that have not been sent:</p>
					<ul class="list-disc pl-5">
						{#each holding as d (d.deviceId + d.name)}
							<li>{d.name}'s {d.phone}: {d.waiting} waiting, last seen {ago(d.lastSeenAt)}</li>
						{/each}
					</ul>
					<p>Ask them to connect and open the scan page first. Scans that arrive after you finish are not counted; they are listed under Arrived late.</p>
				</div>
			</Alert>
		{/if}
		<ul class="grid gap-1.5 text-sm">
			<li><span class="font-semibold tabular-nums">{t.found} of {t.expected}</span> objects on the list found</li>
			<li>
				<span class="font-semibold tabular-nums">{t.pending}</span> not found{#if t.pending}{data.markMissing ? ': they will be marked Missing on their records' : ': they will be listed as missing in the report'}{/if}
			</li>
			<li><span class="font-semibold tabular-nums">{t.misplaced}</span> misplaced, to review after finishing</li>
			<li><span class="font-semibold tabular-nums">{t.unknown}</span> unknown codes</li>
		</ul>
		<form method="POST" action="?/finish" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => (finishOpen = false) })} class="flex justify-end gap-2">
			<Button variant="outline" type="button" onclick={() => (finishOpen = false)}>Not yet</Button>
			<Button type="submit" disabled={busy}>{holding.length ? 'Finish anyway' : 'Finish stocktake'}</Button>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={cancelOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Cancel stocktake {s.stocktakeNumber}?</Dialog.Title>
			<Dialog.Description>Use this for a stocktake that should not count, such as one started for the wrong place. Nothing changes on any object, and the stocktake is kept, read only.</Dialog.Description>
		</Dialog.Header>
		<form method="POST" action="?/cancel" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => (cancelOpen = false) })} class="grid gap-3">
			<div class="grid gap-2">
				<Label for="cancelNote">Reason (optional)</Label>
				<Input id="cancelNote" name="note" maxlength={1000} />
			</div>
			<div class="flex justify-end gap-2">
				<Button variant="outline" type="button" onclick={() => (cancelOpen = false)}>Keep it</Button>
				<Button type="submit" variant="destructive" disabled={busy}>Cancel stocktake</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>
