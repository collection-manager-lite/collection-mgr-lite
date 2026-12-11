<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { BLANK_LOCATION, EHIVE_NEW_FIELD_TYPES } from '#lib/ehive.ts';
	import { USER_FIELD_TYPE_INFO } from '#lib/user-fields.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { onDestroy } from 'svelte';

	let { data } = $props();
	const b = $derived(data.batch);
	const v = $derived(data.view);
	const c = $derived(data.check);
	const img = $derived(data.images);
	let busy = $state(false);
	let showEmpty = $state(false);
	const fmt = (d: Date | string | null) => (d ? formatDateTime(d, data.display.dateFormat, data.display.timeZone) : '');
	const groups = $derived(v ? [...new Set(v.targets.map((t) => t.group))] : []);
	const ready = $derived(!!c?.ok);

	type Problem = { i: number; row: number; field: string; message: string };
	const problemRows = $derived<Problem[]>((c?.problems ?? []).map((p, i) => ({ i, ...p })));
	const problemColumns: DataColumn<Problem>[] = [
		{ id: 'row', header: 'Row', value: (p) => p.row, class: 'w-20' },
		{ id: 'field', header: 'Field', value: (p) => p.field, filter: 'text', cellClass: 'font-mono' },
		{ id: 'message', header: 'Problem', value: (p) => p.message, filter: 'text' }
	];
	type Preview = { row: number; action: string; number: string | null; title: string; changes: string[] };
	const previewColumns: DataColumn<Preview>[] = [
		{ id: 'row', header: 'Row', value: (p) => p.row, class: 'w-20' },
		{ id: 'action', header: 'Change', value: (p) => (p.action === 'add' ? 'Add' : 'Update'), filter: 'select' },
		{ id: 'number', header: 'Number', value: (p) => p.number ?? 'New', filter: 'text', cellClass: 'font-mono whitespace-nowrap' },
		{ id: 'title', header: 'Title', value: (p) => p.title, filter: 'text', cellClass: 'max-w-64 truncate' },
		{ id: 'changes', header: 'What changes', value: (p) => (p.action === 'add' ? 'New object' : p.changes.join(', ')), filter: 'text' }
	];

	let timer: ReturnType<typeof setInterval> | null = null;
	$effect(() => {
		const working = b.status === 'running' || img?.status === 'running';
		if (working && !timer) timer = setInterval(() => invalidateAll(), 1500);
		if (!working && timer) (clearInterval(timer), (timer = null));
	});
	onDestroy(() => timer && clearInterval(timer));
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/import/ehive', label: 'Import from eHive' }, { label: b.filename }]} />
<PageHeader title={b.filename} description="eHive report, {b.rowCount} records, uploaded {fmt(b.createdAt)}{b.createdByName ? ` by ${b.createdByName}` : ''}." helpTopic="ehive-import">
	{#snippet actions()}
		{#if b.status === 'checked'}
			<form method="POST" action="?/cancel" use:enhance={withToast()}><Button type="submit" variant="outline">Cancel</Button></form>
			<form method="POST" action="?/import" use:enhance={withToast({ setBusy: (x) => (busy = x) })}>
				<Button type="submit" disabled={!ready || busy}>{c ? `Import ${c.counts.add + c.counts.update} changes` : 'Import'}</Button>
			</form>
		{:else if b.status === 'imported'}
			<form method="POST" action="?/undo" use:enhance={withToast({ setBusy: (x) => (busy = x) })}>
				<Button type="submit" variant="outline" disabled={busy} onclick={(e) => { if (!confirm('Undo this whole import? Changed fields, locations, stories and valuations go back to how they were, and objects it added are marked Deleted.')) e.preventDefault(); }}>Undo this import</Button>
			</form>
		{/if}
	{/snippet}
</PageHeader>

{#if b.error}<Alert variant="destructive" class="mb-4"><TriangleAlert /><p>{b.error}</p></Alert>{/if}

{#if b.status === 'running'}
	<Alert class="mb-4"><p>Importing {b.rowCount} records. This page updates when it is done.</p></Alert>
{:else if b.status === 'imported'}
	<Alert variant="success" class="mb-4"><p><strong>{b.importedCount} objects added or changed</strong> on {fmt(b.importedAt)}. Add images below. If something is wrong, Undo this import puts every changed field back and marks added objects Deleted.</p></Alert>
{:else if b.status === 'undone'}
	<Alert class="mb-4"><p>This import was undone on {fmt(b.undoneAt)}. Changed fields were put back and added objects are marked Deleted. User fields it made are kept; retire them in Settings, User fields if you do not need them.</p></Alert>
{:else if b.status === 'failed'}
	<Alert class="mb-4"><p>This import was cancelled. Nothing was imported.</p></Alert>
{/if}

{#if v}
	<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (x) => (busy = x) })} class="grid gap-4">
		<section class="rounded-xl border bg-card shadow-xs">
			<div class="flex flex-wrap items-center gap-3 border-b px-5 py-3">
				<h2 class="text-lg font-semibold">1. Columns</h2>
				<p class="text-sm text-muted-foreground">Choose where each eHive column goes. Suggestions come from the eHive field names, or from your last eHive import.</p>
				<label class="ml-auto flex items-center gap-2 text-sm"><input type="checkbox" bind:checked={showEmpty} /> Show empty columns</label>
			</div>
			<div class="overflow-x-auto">
				<table class="w-full text-sm">
					<thead class="text-left text-muted-foreground">
						<tr class="border-b">
							<th class="px-5 py-2 font-medium">eHive column</th>
							<th class="px-3 py-2 font-medium">Sample values</th>
							<th class="px-3 py-2 font-medium">Goes to</th>
						</tr>
					</thead>
					<tbody>
						{#each v.columns as col, i (col.header)}
							<tr class="border-b align-top {col.filled || showEmpty ? '' : 'hidden'}">
								<td class="px-5 py-2">
									<div class="font-medium">{col.header}</div>
									<div class="text-xs text-muted-foreground">{col.known ? `eHive field: ${col.known}` : 'Not a field we know'}, {col.filled} of {b.rowCount} filled</div>
								</td>
								<td class="max-w-80 px-3 py-2 text-muted-foreground">
									{#each col.samples as s, k (k)}<div class="truncate" title={s}>{s}</div>{/each}
								</td>
								<td class="px-3 py-2">
									<NativeSelect class="w-72" name="col:{i}" value={v.config.columns[col.header] ?? 'skip'} aria-label="Where {col.header} goes">
										{#each groups as g (g)}
											<optgroup label={g}>
												{#each v.targets.filter((t) => t.group === g) as t (t.id)}<option value={t.id}>{t.label}</option>{/each}
											</optgroup>
										{/each}
										{#if v.userFields.length}
											<optgroup label="Existing user fields">
												{#each v.userFields as f (f.code)}<option value="uf:{f.code}">{f.name} ({USER_FIELD_TYPE_INFO[f.dataType as keyof typeof USER_FIELD_TYPE_INFO]?.label ?? f.dataType}{f.restricted ? ', Restricted' : ''})</option>{/each}
											</optgroup>
										{/if}
										<optgroup label="New user field, named after the column">
											{#each EHIVE_NEW_FIELD_TYPES as t (t)}<option value="new:{t}">New user field: {USER_FIELD_TYPE_INFO[t].label}</option>{/each}
										</optgroup>
									</NativeSelect>
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</div>
			<p class="border-t px-5 py-3 text-xs text-muted-foreground">
				Several columns can go to Staff notes, a story or one user field; each is added as a "Column: value" line. New user fields are made when you save, in the More fields section, off the website and API until you switch them on in Settings, User fields.
			</p>
		</section>

		<section class="rounded-xl border bg-card shadow-xs">
			<div class="border-b px-5 py-3">
				<h2 class="text-lg font-semibold">2. Locations</h2>
				<p class="text-sm text-muted-foreground">Choose a location code for each eHive location. Imports never create locations; add any you need in Locations first, then come back.</p>
			</div>
			{#if v.locations.length === 0}
				<p class="px-5 py-4 text-sm text-muted-foreground">There are no locations yet. Add them in Locations first.</p>
			{:else}
				<ul class="divide-y">
					{#each v.locationValues as l, i (l.value)}
						<li class="flex flex-wrap items-center gap-3 px-5 py-2 text-sm">
							<span class="min-w-56 font-medium">{l.value === BLANK_LOCATION ? 'No location in eHive' : l.value}</span>
							<span class="text-muted-foreground">{l.count} {l.count === 1 ? 'record' : 'records'}</span>
							<NativeSelect class="ml-auto w-72" name="loc:{i}" value={v.config.locations[l.value] ?? ''} aria-label="Location code for {l.value}">
								<option value="">Choose a location</option>
								{#each v.locations as loc (loc.id)}<option value={loc.code}>{loc.code}, {loc.name}</option>{/each}
							</NativeSelect>
						</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section class="rounded-xl border bg-card p-5 shadow-xs">
			<h2 class="mb-3 text-lg font-semibold">3. Options</h2>
			<div class="grid gap-4 md:grid-cols-2">
				<div class="grid gap-1.5">
					<Label for="delimiter">Repeating values are separated by</Label>
					<NativeSelect id="delimiter" name="delimiter" class="w-full" value={v.config.options.delimiter}>
						<option value="pipe">Pipe (|), recommended</option>
						<option value="newline">New line</option>
						<option value="br">HTML break</option>
						<option value="comma">Comma</option>
					</NativeSelect>
					<p class="text-xs text-muted-foreground">The delimiter chosen when the report was made in eHive.</p>
				</div>
				<div class="grid gap-1.5">
					<Label for="visibility">Visibility of new objects</Label>
					<NativeSelect id="visibility" name="visibility" class="w-full" value={v.config.options.visibility}>
						<option value="match">Match eHive (published records Public, others Private)</option>
						<option value="private">Everything Private</option>
						<option value="public">Everything Public</option>
					</NativeSelect>
					<p class="text-xs text-muted-foreground">Matching eHive needs a column sent to "Published in eHive"; without one, records come in as your default. Nothing goes on your website until you switch it on.</p>
				</div>
				<div class="grid gap-1.5">
					<Label for="restrictedReason">Restricted reason for records with a restriction</Label>
					<NativeSelect id="restrictedReason" name="restrictedReason" class="w-full" value={v.config.options.restrictedReason}>
						<option value="">Bring them in as Private</option>
						{#each v.reasons as r (r)}<option value={r}>{r}</option>{/each}
					</NativeSelect>
				</div>
				<div class="grid gap-1.5">
					<Label for="deaccessioned">Deaccessioned records</Label>
					<NativeSelect id="deaccessioned" name="deaccessioned" class="w-full" value={v.config.options.deaccessioned}>
						<option value="skip">Leave them out</option>
						<option value="include">Bring them in as Accessioned</option>
					</NativeSelect>
					<p class="text-xs text-muted-foreground">A record counts as deaccessioned when a column sent to "Deaccessioned when filled in" has a value.</p>
				</div>
				<div class="grid gap-1.5 md:col-span-2">
					<Label for="rerun">Objects already here from an earlier import</Label>
					<NativeSelect id="rerun" name="rerun" class="w-full max-w-xl" value={v.config.options.rerun}>
						<option value="ehive">eHive wins: mapped fields take eHive's values</option>
						<option value="fill">Only fill empty fields: keep what is already filled in here</option>
					</NativeSelect>
					<p class="text-xs text-muted-foreground">Objects are found again by their eHive record id, then by accession number. Visibility is only set the first time. Columns you skip are never touched.</p>
				</div>
			</div>
		</section>

		<div><Button type="submit" disabled={busy}>{busy ? 'Saving...' : data.saved ? 'Save and check again' : 'Save and check'}</Button></div>
	</form>
{/if}

{#if b.status === 'checked' && !data.saved}
	<Alert class="mt-4"><p>Check the columns, locations and options, then press <strong>Save and check</strong> to see the dry run.</p></Alert>
{/if}

{#if c}
	<h2 id="dry-run" class="mt-6 mb-3 text-xl font-semibold">Dry run</h2>
	{#if c.unmapped.length}
		<Alert variant="destructive" class="mb-4">
			<TriangleAlert />
			<p><strong>Nothing can be imported yet:</strong> choose a location code for {c.unmapped.map((u) => (u.value === BLANK_LOCATION ? 'records with no location' : u.value)).join(', ')} on the Locations step, then save again.</p>
		</Alert>
	{:else if c.unknownLocations.length}
		<Alert variant="destructive" class="mb-4"><TriangleAlert /><p><strong>Nothing can be imported:</strong> a chosen location code does not exist or is retired. Choose another on the Locations step.</p></Alert>
	{:else if c.ok}
		<Alert variant="success" class="mb-4">
			<p>
				<strong>Dry run passed.</strong>
				{c.counts.add} {c.counts.add === 1 ? 'object' : 'objects'} will be added and {c.counts.update} updated{c.matched ? ` (${c.matched} found from earlier imports)` : ''}{c.counts.unchanged ? `; ${c.counts.unchanged} are the same as now` : ''}. Check the list below, then press Import.
			</p>
		</Alert>
	{:else if !c.problemCount}
		<Alert class="mb-4"><p>Every record in this report is the same as in the collection, so there is nothing to import.</p></Alert>
	{/if}
	{#if c.skippedCount}
		<Alert class="mb-4">
			<div class="grid gap-1">
				<p><strong>{c.skippedCount} {c.skippedCount === 1 ? 'record is' : 'records are'} left out</strong></p>
				<ul class="list-disc pl-5 text-sm">{#each c.skipped.slice(0, 20) as s, i (i)}<li>Row {s.row}: {s.message}</li>{/each}</ul>
			</div>
		</Alert>
	{/if}
	{#if c.newValues.length}<Alert class="mb-4"><p>These will be added: {c.newValues.join('; ')}.</p></Alert>{/if}
	{#if c.warnings.length}
		<details class="mb-4 rounded-xl border bg-card p-5 shadow-xs">
			<summary class="cursor-pointer font-semibold">Worth knowing ({c.warningCount})</summary>
			<ul class="mt-3 list-disc pl-5 text-sm">{#each c.warnings as w, i (i)}<li>Row {w.row}, {w.field}: {w.message}</li>{/each}</ul>
			{#if c.warningCount > c.warnings.length}<p class="mt-2 text-sm text-muted-foreground">and {c.warningCount - c.warnings.length} more</p>{/if}
		</details>
	{/if}
	{#if c.problemCount}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">{c.problemCount} {c.problemCount === 1 ? 'problem' : 'problems'} to fix</h2>
			<DataTable id="ehive-import-problems" columns={problemColumns} rows={problemRows} rowKey={(p) => p.i} noun="problems" />
		</section>
	{/if}
	{#if c.preview.length}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">Changes{c.counts.add + c.counts.update > c.preview.length ? ` (first ${c.preview.length})` : ''}</h2>
			<div class="overflow-x-auto"><DataTable id="ehive-import-preview" columns={previewColumns} rows={c.preview} rowKey={(r) => r.row} noun="objects" /></div>
		</section>
	{/if}
{/if}

{#if b.status === 'imported'}
	<section class="mb-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="mb-1 text-lg font-semibold">Images</h2>
		<p class="mb-3 text-sm text-muted-foreground">
			Add a zip of images for the objects in this import. Name each file after the accession number (1987.12.3.jpg, then 1987.12.3-2.jpg and so on) or the eHive record id (12345.jpg). The exact name becomes the primary image, and each image takes the record's eHive rights type. Images already on an object are not added twice.
		</p>
		{#if img}
			<div class="mb-3 flex flex-wrap items-center gap-2 text-sm">
				<Badge variant={img.status === 'running' ? 'secondary' : img.status === 'done' ? 'success' : 'outline'}>{img.status === 'running' ? 'Adding images' : img.status === 'done' ? 'Images added' : 'Images taken off'}</Badge>
				<span>{img.filename}: {img.added} images on {img.objects} objects{img.failed.length ? `, ${img.failed.length} could not be added` : ''}{img.unmatched.length ? `, ${img.unmatched.length} matched no object` : ''}.</span>
				{#if img.status === 'done' && img.mediaIds.length}
					<form method="POST" action="?/undoImages" class="ml-auto" use:enhance={withToast()}>
						<Button type="submit" variant="outline" size="sm" onclick={(e) => { if (!confirm('Take off every image this step added? They are retired, not deleted.')) e.preventDefault(); }}>Take these images off</Button>
					</form>
				{/if}
			</div>
			{#if img.failed.length}<details class="mb-3 text-sm"><summary class="cursor-pointer">Could not be added</summary><ul class="mt-1 list-disc pl-5">{#each img.failed as f, i (i)}<li>{f}</li>{/each}</ul></details>{/if}
			{#if img.unmatched.length}<details class="mb-3 text-sm"><summary class="cursor-pointer">Matched no object</summary><ul class="mt-1 list-disc pl-5 font-mono text-xs">{#each img.unmatched as f, i (i)}<li>{f}</li>{/each}</ul></details>{/if}
		{/if}
		{#if img?.status !== 'running'}
			<form method="POST" action="?/images" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (x) => (busy = x) })} class="flex flex-wrap items-end gap-3">
				<div class="grid gap-1.5">
					<Label for="zip">Images zip (up to 500 MB)</Label>
					<Input id="zip" name="zip" type="file" accept=".zip,application/zip" required />
				</div>
				<Button type="submit" disabled={busy}>{busy ? 'Uploading...' : 'Add images'}</Button>
			</form>
		{/if}
	</section>
{/if}

{#if data.objects.length}
	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 text-lg font-semibold">Objects added or changed</h2>
		<ul class="divide-y">
			{#each data.objects as ob (ob.objectNumber)}
				<li class="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
					<a class="font-mono font-medium hover:underline" href="/admin/objects/{ob.objectNumber}">{ob.accessionNumber ?? ob.objectNumber}</a>
					<span class="truncate">{ob.title}</span>
					<span class="ml-auto"><StatusBadge status={ob.status} decision={null} /></span>
				</li>
			{/each}
		</ul>
		{#if b.importedCount > data.objects.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Showing the first {data.objects.length} of {b.importedCount}.</p>{/if}
	</section>
{/if}
