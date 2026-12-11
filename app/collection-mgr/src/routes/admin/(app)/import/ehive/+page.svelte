<script lang="ts">
	import { enhance } from '$app/forms';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDateTime } from '#lib/format.ts';

	let { data } = $props();
	let busy = $state(false);
	const fmt = (d: Date | string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);
	const STATUS: Record<string, { label: string; variant: 'success' | 'secondary' | 'warning' | 'destructive' | 'outline' }> = {
		checked: { label: 'Waiting to import', variant: 'warning' },
		running: { label: 'Importing', variant: 'secondary' },
		imported: { label: 'Imported', variant: 'success' },
		failed: { label: 'Cancelled', variant: 'outline' },
		undone: { label: 'Undone', variant: 'outline' }
	};
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/objects', label: 'Objects' }, { label: 'Import from eHive' }]} />
<PageHeader title="Import from eHive" description="Bring a collection across from eHive, or update it again later, from a CSV report made in eHive. Nothing is saved until you have checked the dry run." helpTopic="ehive-import" />

<IntroBanner id="import-ehive">
	Add your locations in Locations first: imports never create them. Then, in eHive, open Total object records, press Create Report, choose CSV, the Detail view and the Pipe (|) delimiter, and download the report.
</IntroBanner>

<form method="POST" action="?/upload" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-5 rounded-xl border bg-card p-5 shadow-xs">
	<div class="grid max-w-xl gap-2">
		<Label for="file">eHive CSV report</Label>
		<Input id="file" name="file" type="file" accept=".csv,text/csv" required />
		<p class="text-xs text-muted-foreground">
			Up to {data.maxRecords} records and {data.maxMb} MB. For a bigger collection, search for part of it in eHive and make a report for each part. Next you choose where each eHive column goes; the choices are remembered for next time.
		</p>
	</div>
	<div><Button type="submit" disabled={busy}>{busy ? 'Uploading...' : 'Upload and map columns'}</Button></div>
</form>

<details class="mt-4 rounded-xl border bg-card p-5 shadow-xs">
	<summary class="cursor-pointer font-semibold">What comes across</summary>
	<dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
		<dt class="font-medium">Records</dt>
		<dd class="text-muted-foreground">Every eHive record becomes an object. The eHive object number becomes the accession number, kept exactly as written, and the object gets a new object number here.</dd>
		<dt class="font-medium">Fields</dt>
		<dd class="text-muted-foreground">You choose where each eHive column goes: one of our fields, a user field (new or existing), a story, the staff notes, or nowhere.</dd>
		<dt class="font-medium">Locations</dt>
		<dd class="text-muted-foreground">Each eHive location is matched to one of your location codes.</dd>
		<dt class="font-medium">Images</dt>
		<dd class="text-muted-foreground">After the import, add a zip of images named after the accession number (or the eHive record id). Each image takes its record's eHive rights type.</dd>
		<dt class="font-medium">Running again</dt>
		<dd class="text-muted-foreground">Import a new report later to update the same objects. By default eHive's values win for the columns you mapped; you can choose to fill only empty fields instead.</dd>
	</dl>
</details>

<section class="mt-4 rounded-xl border bg-card shadow-xs">
	<h2 class="border-b px-5 py-3 text-lg font-semibold">Recent eHive imports</h2>
	{#if data.batches.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">No eHive imports yet. Make a CSV report in eHive (Detail view) and upload it above.</p>
	{:else}
		<ul class="divide-y">
			{#each data.batches as b (b.id)}
				<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
					<Badge variant={STATUS[b.status].variant}>{STATUS[b.status].label}</Badge>
					<a class="font-medium hover:underline" href="/admin/import/ehive/{b.id}">{b.filename}</a>
					<span class="text-muted-foreground">{b.status === 'imported' || b.status === 'undone' ? `${b.importedCount} objects changed` : `${b.rowCount} records`}</span>
					<span class="ml-auto text-muted-foreground">{fmt(b.createdAt)}{b.createdByName ? `, ${b.createdByName}` : ''}</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>
