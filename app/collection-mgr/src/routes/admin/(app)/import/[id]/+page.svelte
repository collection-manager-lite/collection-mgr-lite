<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import StatusBadge from '#lib/components/records/status-badge.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDateTime } from '#lib/format.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { onDestroy } from 'svelte';

	let { data } = $props();
	const b = $derived(data.batch);
	const c = $derived(data.check);
	const j = $derived(data.jsonCheck);
	const sc = $derived(data.storiesCheck);
	const isJson = $derived(b.mode === 'json');
	const isStories = $derived(b.mode === 'stories');
	// Help topic for each kind of import (written out so the help check can see them all).
	const HELP = { json: { helpTopic: 'json-import' }, stories: { helpTopic: 'story-import' }, csv: { helpTopic: 'csv-import' } };
	const ready = $derived(isStories ? !!sc?.ok : isJson ? !!j?.ok : !!c?.ok);
	type StoryProblem = { i: number; row: number; field: string; message: string };
	const storyProblemRows = $derived<StoryProblem[]>((sc?.problems ?? []).map((p, i) => ({ i, ...p })));
	const storyProblemColumns: DataColumn<StoryProblem>[] = [
		{ id: 'row', header: 'Story no.', value: (p) => p.row, class: 'w-24' },
		{ id: 'field', header: 'Field', value: (p) => p.field, filter: 'text', cellClass: 'font-mono' },
		{ id: 'message', header: 'Problem', value: (p) => p.message, filter: 'text' }
	];
	type StoryPreview = { row: number; action: string; number: string; accessionNumber: string | null; objectTitle: string; title: string; changes: string[] };
	const storyPreviewColumns: DataColumn<StoryPreview>[] = [
		{ id: 'row', header: 'Story no.', value: (p) => p.row, class: 'w-24' },
		{ id: 'action', header: 'Change', value: (p) => (p.action === 'add' ? 'Add' : 'Update'), filter: 'select' },
		{ id: 'object', header: 'Object', value: (p) => p.accessionNumber ?? p.number, filter: 'text', cellClass: 'font-mono whitespace-nowrap' },
		{ id: 'objectTitle', header: 'Object title', value: (p) => p.objectTitle, filter: 'text', cellClass: 'max-w-56 truncate' },
		{ id: 'title', header: 'Story', value: (p) => p.title, filter: 'text', cellClass: 'max-w-64 truncate' },
		{ id: 'changes', header: 'What changes', value: (p) => (p.action === 'add' ? 'New story' : p.changes.join(', ')), filter: 'text' }
	];
	type JsonProblem = { i: number; row: number; field: string; message: string };
	const jsonProblemRows = $derived<JsonProblem[]>((j?.problems ?? []).map((p, i) => ({ i, ...p })));
	const jsonProblemColumns: DataColumn<JsonProblem>[] = [
		{ id: 'row', header: 'Object', value: (p) => p.row, class: 'w-20' },
		{ id: 'field', header: 'Field', value: (p) => p.field, filter: 'text', cellClass: 'font-mono' },
		{ id: 'message', header: 'Problem', value: (p) => p.message, filter: 'text' }
	];
	type JsonPreview = { row: number; action: string; number: string | null; title: string; changes: string[] };
	const jsonPreviewColumns: DataColumn<JsonPreview>[] = [
		{ id: 'row', header: 'Object', value: (p) => p.row, class: 'w-20' },
		{ id: 'action', header: 'Change', value: (p) => (p.action === 'add' ? 'Add' : 'Update'), filter: 'select' },
		{ id: 'number', header: 'Number', value: (p) => p.number ?? 'New', filter: 'text', cellClass: 'font-mono whitespace-nowrap' },
		{ id: 'title', header: 'Title', value: (p) => p.title, filter: 'text', cellClass: 'max-w-64 truncate' },
		{ id: 'changes', header: 'What changes', value: (p) => (p.action === 'add' ? 'New object' : p.changes.join(', ')), filter: 'text' }
	];
	let busy = $state(false);
	const fmt = (d: Date | string | null) => (d ? formatDateTime(d, data.display.dateFormat, data.display.timeZone) : '');
	const mapping = $derived(b.mapping as Record<string, string>);
	const previewKeys = $derived(c ? c.fields.filter((f) => Object.values(mapping).includes(f.key)) : []);
	type Problem = { i: number; row: number; field: string; message: string };
	const problemRows = $derived<Problem[]>((c?.problems ?? []).map((p, i) => ({ i, row: p.row, field: p.field, message: p.message })));
	const problemColumns: DataColumn<Problem>[] = [
		{ id: 'row', header: 'Row', value: (p) => p.row, class: 'w-20' },
		{ id: 'field', header: 'Column', value: (p) => p.field, filter: 'text', cellClass: 'font-mono' },
		{ id: 'message', header: 'Problem', value: (p) => p.message, filter: 'text' }
	];
	type PreviewRow = Record<string, string> & { __row: string };
	const previewRows = $derived<PreviewRow[]>((c?.preview ?? []).map((r, i) => ({ ...(r as Record<string, string>), __row: String(i) })));
	const previewColumns = $derived<DataColumn<PreviewRow>[]>(
		previewKeys.map((f) => ({ id: f.key, header: f.header, value: (r: PreviewRow) => r[f.key] ?? '', filter: 'text' as const, class: 'whitespace-nowrap', cellClass: 'max-w-56 truncate' }))
	);

	let timer: ReturnType<typeof setInterval> | null = null;
	$effect(() => {
		if (b.status === 'running' && !timer) timer = setInterval(() => invalidateAll(), 1500);
		if (b.status !== 'running' && timer) (clearInterval(timer), (timer = null));
	});
	onDestroy(() => timer && clearInterval(timer));
</script>

<Breadcrumb
	items={[
		{ href: '/admin', label: 'Dashboard' },
		...(isStories ? [{ href: '/admin/stories', label: 'Stories' }] : []),
		isStories ? { href: '/admin/import/stories', label: 'Import stories' } : isJson ? { href: '/admin/import/json', label: 'Import JSON' } : { href: '/admin/import', label: 'Import CSV' },
		{ label: b.filename }
	]}
/>
<PageHeader
	title={b.filename}
	description="{isStories ? `Stories file, ${b.rowCount} stories` : isJson ? `JSON file, ${b.rowCount} objects` : `${b.mode === 'accessioned' ? 'Existing collection' : 'New arrivals'}, ${b.rowCount} rows`}, uploaded {fmt(b.createdAt)}{b.createdByName ? ` by ${b.createdByName}` : ''}."
	helpTopic={(isStories ? HELP.stories : isJson ? HELP.json : HELP.csv).helpTopic}
>
	{#snippet actions()}
		{#if b.status === 'checked'}
			<form method="POST" action="?/cancel" use:enhance={withToast()}><Button type="submit" variant="outline">Cancel</Button></form>
			<form method="POST" action="?/import" use:enhance={withToast({ setBusy: (v) => (busy = v) })}>
				<Button type="submit" disabled={!ready || busy}>{isStories && sc ? `Import ${sc.counts.add + sc.counts.update} stories` : isJson && j ? `Import ${j.counts.add + j.counts.update} changes` : `Import ${b.rowCount} objects`}</Button>
			</form>
		{:else if b.status === 'imported'}
			<form method="POST" action="?/undo" use:enhance={withToast({ setBusy: (v) => (busy = v) })}>
				<Button type="submit" variant="outline" disabled={busy} onclick={(e) => { if (!confirm(isStories ? 'Undo this whole import? Stories it added are retired and stories it changed go back to how they were.' : isJson ? 'Undo this whole import? Changed fields, locations, stories and valuations go back to how they were, and objects it added are marked Deleted.' : 'Undo this whole import? Every object it added will be marked Deleted.')) e.preventDefault(); }}>Undo this import</Button>
			</form>
		{/if}
	{/snippet}
</PageHeader>

{#if b.error}<Alert variant="destructive" class="mb-4"><TriangleAlert /><p>{b.error}</p></Alert>{/if}

{#if b.status === 'running'}
	<Alert class="mb-4"><p>Importing {b.rowCount} {isStories ? 'stories' : 'objects'}. This page updates when it is done.</p></Alert>
{:else if b.status === 'imported'}
	{#if isStories}
		<Alert variant="success" class="mb-4"><p><strong>{b.importedCount} stories added or changed</strong> on {fmt(b.importedAt)}. If something is wrong, Undo this import retires the added stories and puts changed stories back.</p></Alert>
	{:else if isJson}
		<Alert variant="success" class="mb-4"><p><strong>{b.importedCount} objects added or changed</strong> on {fmt(b.importedAt)}. If something is wrong, Undo this import puts every changed field back and marks added objects Deleted.</p></Alert>
	{:else}
		<Alert variant="success" class="mb-4"><p><strong>{b.importedCount} objects imported</strong> on {fmt(b.importedAt)}. If something is wrong, Undo this import marks them all Deleted so you can fix the file and import it again.</p></Alert>
	{/if}
{:else if b.status === 'undone'}
	<Alert class="mb-4"><p>This import was undone on {fmt(b.undoneAt)}. {isStories ? 'Added stories were retired and changed stories were put back.' : isJson ? 'Changed fields were put back and added objects are marked Deleted.' : 'Its objects are marked Deleted and their accession numbers are free to use again.'}</p></Alert>
{:else if b.status === 'failed'}
	<Alert class="mb-4"><p>This import was cancelled. Nothing was imported.</p></Alert>
{/if}

{#if sc}
	{#if sc.ok}
		<Alert variant="success" class="mb-4">
			<p>
				<strong>Dry run passed.</strong>
				{sc.counts.add} {sc.counts.add === 1 ? 'story' : 'stories'} will be added and {sc.counts.update} updated, on {sc.counts.objects} {sc.counts.objects === 1 ? 'object' : 'objects'}{sc.counts.unchanged ? `; ${sc.counts.unchanged} ${sc.counts.unchanged === 1 ? 'is' : 'are'} the same as now and will be left alone` : ''}. Check the list below, then press Import.
			</p>
		</Alert>
	{:else if !sc.problemCount}
		<Alert class="mb-4"><p>Every story in this file is the same as in the collection, so there is nothing to import.</p></Alert>
	{/if}
	{#if sc.newValues.length}
		<Alert class="mb-4"><p>These will be added: {sc.newValues.join('; ')}.</p></Alert>
	{/if}
	{#if sc.warnings.length}
		<Alert class="mb-4">
			<div class="grid gap-1">
				<p><strong>Worth checking</strong></p>
				<ul class="list-disc pl-5 text-sm">{#each sc.warnings as w, i (i)}<li>Story {w.row}: {w.message}</li>{/each}</ul>
				{#if sc.warningCount > sc.warnings.length}<p class="text-sm text-muted-foreground">and {sc.warningCount - sc.warnings.length} more</p>{/if}
			</div>
		</Alert>
	{/if}
	{#if sc.problemCount}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">Nothing can be imported: {sc.problemCount} {sc.problemCount === 1 ? 'problem' : 'problems'} to fix in the file</h2>
			<DataTable id="stories-import-problems" columns={storyProblemColumns} rows={storyProblemRows} rowKey={(p) => p.i} noun="problems" />
			{#if sc.problemCount > sc.problems.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Showing the first {sc.problems.length}.</p>{/if}
		</section>
	{/if}
	{#if sc.preview.length}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">Stories{sc.counts.add + sc.counts.update > sc.preview.length ? ` (first ${sc.preview.length})` : ''}</h2>
			<div class="overflow-x-auto">
				<DataTable id="stories-import-preview" columns={storyPreviewColumns} rows={sc.preview} rowKey={(r) => r.row} noun="stories" />
			</div>
		</section>
	{/if}
{/if}

{#if data.storyList.length}
	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 text-lg font-semibold">Stories added or changed</h2>
		<ul class="divide-y">
			{#each data.storyList as st (st.id)}
				<li class="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
					<a class="font-medium hover:underline" href="/admin/objects/{st.objectNumber}?tab=stories">{st.accessionNumber ?? st.objectNumber}</a>
					<span class="truncate text-muted-foreground">{st.objectTitle}</span>
					<span class="truncate">{st.title}</span>
					<span class="ml-auto text-xs text-muted-foreground">{!st.active ? 'Retired' : st.added ? 'Added' : 'Updated'}</span>
				</li>
			{/each}
		</ul>
		{#if b.importedCount > data.storyList.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Showing the first {data.storyList.length} of {b.importedCount}.</p>{/if}
	</section>
{/if}

{#if j}
	{#if j.unknownLocations.length}
		<Alert variant="destructive" class="mb-4">
			<TriangleAlert />
			<div class="grid gap-2">
				<p><strong>Nothing can be imported: {j.unknownLocations.length} {j.unknownLocations.length === 1 ? 'object names a location code' : 'objects name location codes'} that {j.unknownLocations.length === 1 ? 'does' : 'do'} not exist.</strong> Imports never create locations. Fix the codes in the file and upload it again, or ask an Admin to add the locations in Locations first.</p>
				<ul class="list-disc pl-5 text-sm">
					{#each j.unknownLocations.slice(0, 20) as u (u.row)}<li>Object {u.row}: <span class="font-mono">{u.code}</span>{u.retired ? ' (retired)' : ''}</li>{/each}
					{#if j.unknownLocations.length > 20}<li>and {j.unknownLocations.length - 20} more</li>{/if}
				</ul>
			</div>
		</Alert>
	{:else if j.ok}
		<Alert variant="success" class="mb-4">
			<p>
				<strong>Dry run passed.</strong>
				{j.counts.update} {j.counts.update === 1 ? 'object' : 'objects'} will be updated and {j.counts.add} added{j.counts.unchanged ? `; ${j.counts.unchanged} ${j.counts.unchanged === 1 ? 'is' : 'are'} the same as now and will be left alone` : ''}.
				{#if j.follows}{j.follows} {j.follows === 1 ? 'part' : 'parts'} will move or change collection with {j.follows === 1 ? 'its' : 'their'} whole.{/if}
				Check the list below, then press Import.
			</p>
		</Alert>
	{:else if !j.problemCount}
		<Alert class="mb-4"><p>Every object in this file is the same as in the collection, so there is nothing to import.</p></Alert>
	{/if}

	{#if j.newValues.length}
		<Alert class="mb-4"><p>These will be added: {j.newValues.join('; ')}.</p></Alert>
	{/if}
	{#if j.warnings.length}
		<Alert class="mb-4">
			<div class="grid gap-1">
				<p><strong>Worth knowing</strong></p>
				<ul class="list-disc pl-5 text-sm">{#each j.warnings as w, i (i)}<li>Object {w.row}: {w.message}</li>{/each}</ul>
			</div>
		</Alert>
	{/if}

	{#if j.problemCount}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">{j.problemCount} {j.problemCount === 1 ? 'problem' : 'problems'} to fix in the file</h2>
			<DataTable id="json-import-problems" columns={jsonProblemColumns} rows={jsonProblemRows} rowKey={(p) => p.i} noun="problems" />
			{#if j.problemCount > j.problems.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Showing the first {j.problems.length}.</p>{/if}
		</section>
	{/if}

	{#if j.preview.length}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">Changes{j.counts.add + j.counts.update > j.preview.length ? ` (first ${j.preview.length})` : ''}</h2>
			<div class="overflow-x-auto">
				<DataTable id="json-import-preview" columns={jsonPreviewColumns} rows={j.preview} rowKey={(r) => r.row} noun="objects" />
			</div>
		</section>
	{/if}
{/if}

{#if c}
	{#if c.unknownLocations.length}
		<Alert variant="destructive" class="mb-4">
			<TriangleAlert />
			<div class="grid gap-2">
				<p><strong>Nothing can be imported: {c.unknownLocations.length} {c.unknownLocations.length === 1 ? 'row names a location code' : 'rows name location codes'} that {c.unknownLocations.length === 1 ? 'does' : 'do'} not exist.</strong> Imports never create locations. Fix the codes in the file and upload it again, or ask an Admin to add the locations in Locations first.</p>
				<ul class="list-disc pl-5 text-sm">
					{#each c.unknownLocations.slice(0, 20) as u (u.row)}<li>Row {u.row}: <span class="font-mono">{u.code}</span>{u.retired ? ' (retired)' : ''}</li>{/each}
					{#if c.unknownLocations.length > 20}<li>and {c.unknownLocations.length - 20} more</li>{/if}
				</ul>
			</div>
		</Alert>
	{:else if c.ok}
		<Alert variant="success" class="mb-4"><p><strong>Dry run passed.</strong> All {b.rowCount} rows are ready. Check the preview below, then press Import.</p></Alert>
	{/if}

	{#if c.images}
		<section class="mb-4 rounded-xl border bg-card p-5 shadow-xs">
			<h2 class="text-lg font-semibold">Images zip</h2>
			<p class="mt-1 text-sm">
				{c.images.imageCount} {c.images.imageCount === 1 ? 'image' : 'images'} in the zip. {c.images.matchedImages} will be added to {c.images.matchedRows} {c.images.matchedRows === 1 ? 'object' : 'objects'}{c.images.usesColumn ? ', matched by the images column and, where it is empty, by accession number' : ', matched by accession number'}. The first image for each object becomes its primary image.
			</p>
			{#if c.images.unused.length}
				<details class="mt-2 text-sm">
					<summary class="cursor-pointer text-muted-foreground">{c.images.imageCount - c.images.matchedImages} {c.images.imageCount - c.images.matchedImages === 1 ? 'image matches' : 'images match'} no row and will be left out</summary>
					<ul class="mt-2 grid gap-0.5 font-mono text-xs sm:grid-cols-2">{#each c.images.unused as u (u)}<li class="truncate">{u}</li>{/each}</ul>
				</details>
			{/if}
		</section>
	{:else if c.listsImagesWithoutZip}
		<Alert class="mb-4"><p>The file has an <span class="font-mono">images</span> column, but no images zip was uploaded, so no images will be added. To add them, cancel and upload the CSV again with its images zip.</p></Alert>
	{/if}

	{#if c.problemCount}
		<section class="mb-4 rounded-xl border bg-card shadow-xs">
			<h2 class="border-b px-5 py-3 text-lg font-semibold">{c.problemCount} {c.problemCount === 1 ? 'problem' : 'problems'} to fix in the file</h2>
			<DataTable id="import-problems" columns={problemColumns} rows={problemRows} rowKey={(p) => p.i} noun="problems" />
			{#if c.problemCount > c.problems.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Showing the first {c.problems.length}.</p>{/if}
		</section>
	{/if}

	<form method="POST" action="?/mapping" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="mb-4 rounded-xl border bg-card shadow-xs">
		<div class="flex flex-wrap items-center gap-3 border-b px-5 py-3">
			<h2 class="mr-auto text-lg font-semibold">Columns</h2>
			<NativeSelect name="mode" value={b.mode} aria-label="What is in the file">
				<option value="accessioned">Existing collection (Accessioned)</option>
				<option value="received">New arrivals (Received)</option>
			</NativeSelect>
			<Button type="submit" variant="outline" disabled={busy}>Check again</Button>
		</div>
		<div class="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-3">
			{#each c.headers.filter(Boolean) as h (h)}
				<label class="grid gap-1 text-sm">
					<span class="font-mono">{h}</span>
					<NativeSelect class="w-full" name="map:{h}" value={mapping[h] ?? ''}>
						<option value="">Ignore this column</option>
						{#each c.fields as f (f.key)}<option value={f.key}>{f.header}</option>{/each}
					</NativeSelect>
				</label>
			{/each}
		</div>
		{#if c.unmatched.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Ignored: {c.unmatched.join(', ')}. Choose a field above if they should be imported.</p>{/if}
	</form>

	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 text-lg font-semibold">Preview (first {c.preview.length} rows)</h2>
		<div class="overflow-x-auto">
			<DataTable id="import-preview" columns={previewColumns} rows={previewRows} rowKey={(r) => r.__row} noun="rows" />
		</div>
	</section>
{/if}

{#if data.objects.length}
	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 text-lg font-semibold">{isJson ? 'Objects added or changed' : 'Objects from this import'}</h2>
		<ul class="divide-y">
			{#each data.objects as ob (ob.objectNumber)}
				<li class="flex flex-wrap items-center gap-3 px-5 py-2.5 text-sm">
					<a class="font-medium hover:underline" href="/admin/objects/{ob.objectNumber}">{ob.accessionNumber ?? ob.objectNumber}</a>
					<span class="truncate">{ob.title}</span>
					<span class="ml-auto"><StatusBadge status={ob.status} decision={null} /></span>
				</li>
			{/each}
		</ul>
		{#if b.importedCount > data.objects.length}<p class="border-t px-5 py-3 text-sm text-muted-foreground">Showing the first {data.objects.length} of {b.importedCount}.{#if !isJson} <a class="underline" href="/admin/objects?q=import%20{b.id}">Find them all</a>{/if}</p>{/if}
	</section>
{/if}


