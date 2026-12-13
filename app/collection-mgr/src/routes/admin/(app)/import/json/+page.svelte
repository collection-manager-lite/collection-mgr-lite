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
	import Download from '@lucide/svelte/icons/download';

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

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/objects', label: 'Objects' }, { label: 'Import JSON' }]} />
<PageHeader title="Import JSON" description="Update objects, or add new ones, from a file made by Export JSON. Nothing is saved until you have checked the dry run." helpTopic="json-import">
	{#snippet actions()}
		<Button variant="outline" href="/admin/objects/export/schema" data-sveltekit-reload title="The JSON Schema that describes the file"><Download /> Download schema</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="import-json">
	Export JSON from the Objects list, change the file (by hand or with another program), then upload it here. Objects are matched by object number, then accession number; objects with no match are added. Locations must already exist.
</IntroBanner>

<form method="POST" action="?/upload" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-5 rounded-xl border bg-card p-5 shadow-xs">
	<div class="grid max-w-xl gap-2">
		<Label for="file">JSON file</Label>
		<Input id="file" name="file" type="file" accept=".json,application/json" required />
		<p class="text-xs text-muted-foreground">
			Up to {data.maxObjects} objects and {data.maxMb} MB. Only what is in the file changes: leave a field out to keep it as it is, or set it to null to clear it. Status, numbers, parts, images and documents are never changed by an import.
		</p>
	</div>
	<div><Button type="submit" disabled={busy}>{busy ? 'Uploading...' : 'Upload and check'}</Button></div>
</form>

<details class="mt-4 rounded-xl border bg-card p-5 shadow-xs">
	<summary class="cursor-pointer font-semibold">What an import can change</summary>
	<dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
		<dt class="font-medium">Catalogue fields</dt>
		<dd class="text-muted-foreground">Title, description, object type, materials, tags, maker, dates, dimensions (millimetres and grams), credit line, inscription, condition, hazards and handling notes, notes, custom fields, entry reason and note, acquisition method, date and note.</dd>
		<dt class="font-medium">Collection</dt>
		<dd class="text-muted-foreground">Matched by name and added if missing. Parts go with their whole.</dd>
		<dt class="font-medium">Location</dt>
		<dd class="text-muted-foreground">By code only. A change is a move, written to the location history, and parts move too. Imports never create locations.</dd>
		<dt class="font-medium">Visibility</dt>
		<dd class="text-muted-foreground">Public, Private or Restricted (with a reason).</dd>
		<dt class="font-medium">Stories and valuations</dt>
		<dd class="text-muted-foreground">With an id they are updated; without one they are added. Ones left out of the file are kept.</dd>
		<dt class="font-medium">Read only</dt>
		<dd class="text-muted-foreground">Status, object and accession numbers of existing objects, parts, images, documents, location history and Spectrum steps. Use the actions on the record page for those.</dd>
	</dl>
</details>

<section class="mt-4 rounded-xl border bg-card shadow-xs">
	<h2 class="border-b px-5 py-3 text-lg font-semibold">Recent JSON imports</h2>
	{#if data.batches.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">No JSON imports yet. On Objects, choose Export, then Export JSON, to get a file in the right format.</p>
	{:else}
		<ul class="divide-y">
			{#each data.batches as b (b.id)}
				<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
					<Badge variant={STATUS[b.status].variant}>{STATUS[b.status].label}</Badge>
					<a class="font-medium hover:underline" href="/admin/import/{b.id}">{b.filename}</a>
					<span class="text-muted-foreground">{b.status === 'imported' || b.status === 'undone' ? `${b.importedCount} objects changed` : `${b.rowCount} objects`}</span>
					<span class="ml-auto text-muted-foreground">{fmt(b.createdAt)}{b.createdByName ? `, ${b.createdByName}` : ''}</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>
