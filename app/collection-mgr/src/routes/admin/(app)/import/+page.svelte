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
	let mode = $state<'received' | 'accessioned'>('accessioned');
	const fmt = (d: Date | string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);
	const STATUS: Record<string, { label: string; variant: 'success' | 'secondary' | 'warning' | 'destructive' | 'outline' }> = {
		checked: { label: 'Waiting to import', variant: 'warning' },
		running: { label: 'Importing', variant: 'secondary' },
		imported: { label: 'Imported', variant: 'success' },
		failed: { label: 'Cancelled', variant: 'outline' },
		undone: { label: 'Undone', variant: 'outline' }
	};
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/objects', label: 'Objects' }, { label: 'Import CSV' }]} />
<PageHeader title="Import CSV" description="Add many objects at once from a spreadsheet saved as CSV. Nothing is saved until you have checked the dry run." helpTopic="csv-import">
	{#snippet actions()}
		<Button variant="outline" href="/admin/import/template" data-sveltekit-reload><Download /> Download template</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="import">
	Locations are given by their code and must already exist. If any row names a location code that does not exist, the whole file is held back until it is fixed.
</IntroBanner>

<form method="POST" action="?/upload" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-5 rounded-xl border bg-card p-5 shadow-xs">
	<fieldset class="grid gap-3">
		<legend class="mb-2 font-semibold">What is in the file?</legend>
		<label class="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-accent/40">
			<input type="radio" name="mode" value="accessioned" bind:group={mode} class="mt-1" />
			<span class="grid gap-0.5">
				<span class="font-medium">Existing collection</span>
				<span class="text-sm text-muted-foreground">Objects you already own, moving in from a spreadsheet or another system. They come in as Accessioned and keep their accession numbers exactly as written.</span>
			</span>
		</label>
		<label class="flex cursor-pointer gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-accent/40">
			<input type="radio" name="mode" value="received" bind:group={mode} class="mt-1" />
			<span class="grid gap-0.5">
				<span class="font-medium">New arrivals</span>
				<span class="text-sm text-muted-foreground">Objects just received. They come in as Received in Object entry, share one receipt number, and wait for a decision.</span>
			</span>
		</label>
	</fieldset>
	<div class="grid max-w-xl gap-2">
		<Label for="file">CSV file</Label>
		<Input id="file" name="file" type="file" accept=".csv,text/csv" required />
		<p class="text-xs text-muted-foreground">Up to {data.maxRows} rows and 10 MB. In Excel use File, Save As, "CSV UTF-8". Every object gets a new object number.</p>
	</div>
	<div class="grid max-w-xl gap-2">
		<Label for="images">Images zip <span class="font-normal text-muted-foreground">(optional)</span></Label>
		<Input id="images" name="images" type="file" accept=".zip,application/zip" />
		<p class="text-xs text-muted-foreground">
			A zip of photos to add to the new objects, up to {data.maxZipMb} MB. List the file names in an <span class="font-mono">images</span> column (separated by semicolons), or name each file after the accession number, for example <span class="font-mono">1987.12.3.jpg</span> and <span class="font-mono">1987.12.3-2.jpg</span>. The first image for each object becomes its primary image.
		</p>
	</div>
	<div><Button type="submit" disabled={busy}>{busy ? 'Uploading...' : 'Upload and check'}</Button></div>
</form>

<details class="mt-4 rounded-xl border bg-card p-5 shadow-xs">
	<summary class="cursor-pointer font-semibold">Columns the import understands</summary>
	<p class="mt-2 text-sm text-muted-foreground">Headings are matched for you, and you can change the matching after uploading. Columns that match nothing are ignored.</p>
	<dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
		{#each data.fields as f (f.header)}
			<dt class="font-mono">{f.header}{#if f.required.length}<span class="text-destructive"> *</span>{/if}</dt>
			<dd class="text-muted-foreground">{f.hint}</dd>
		{/each}
	</dl>
</details>

<section class="mt-4 rounded-xl border bg-card shadow-xs">
	<h2 class="border-b px-5 py-3 text-lg font-semibold">Recent imports</h2>
	{#if data.batches.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">No imports yet. Download the template to see the columns, fill it in, then upload it above.</p>
	{:else}
		<ul class="divide-y">
			{#each data.batches as b (b.id)}
				<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
					<Badge variant={STATUS[b.status].variant}>{STATUS[b.status].label}</Badge>
					<a class="font-medium hover:underline" href="/admin/import/{b.id}">{b.filename}</a>
					<span class="text-muted-foreground">{b.mode === 'accessioned' ? 'Existing collection' : 'New arrivals'}, {b.status === 'imported' || b.status === 'undone' ? `${b.importedCount} objects` : `${b.rowCount} rows`}</span>
					<span class="ml-auto text-muted-foreground">{fmt(b.createdAt)}{b.createdByName ? `, ${b.createdByName}` : ''}</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>
