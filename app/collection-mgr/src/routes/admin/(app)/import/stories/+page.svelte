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
	const example = `{
  "format": "collection-mgr-lite.stories",
  "version": 1,
  "stories": [
    {
      "accessionNumber": "2025.100.1",
      "objectTitle": "Tea set",
      "title": "Sunday afternoons",
      "storyteller": "The donor's daughter",
      "markdown": "## Sunday afternoons\\n\\nThe set came out only for visitors...",
      "visibility": "public"
    }
  ]
}`;
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/stories', label: 'Stories' }, { label: 'Import stories' }]} />
<PageHeader title="Import stories" description="Add stories to objects that are already recorded, from a JSON file. Nothing is saved until you have checked the dry run." helpTopic="story-import">
	{#snippet actions()}
		<Button variant="outline" href="/admin/import/stories/schema" data-sveltekit-reload title="The JSON Schema that describes a stories file"><Download /> Download schema</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="import-stories">
	Each story in the file names its object by object number or accession number. Stories are added to those objects, or update a story with the same title, and every object must already be in the collection.
</IntroBanner>

<form method="POST" action="?/upload" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-5 rounded-xl border bg-card p-5 shadow-xs">
	<div class="grid max-w-xl gap-2">
		<Label for="file">Stories file (JSON)</Label>
		<Input id="file" name="file" type="file" accept=".json,application/json" required />
		<p class="text-xs text-muted-foreground">
			Up to {data.maxStories} stories and {data.maxMb} MB. Story text is Markdown. New stories are Private unless the file says otherwise. If any story names an object that cannot be found, nothing is imported until the file is fixed.
		</p>
	</div>
	<div><Button type="submit" disabled={busy}>{busy ? 'Uploading...' : 'Upload and check'}</Button></div>
</form>

<details class="mt-4 rounded-xl border bg-card p-5 shadow-xs">
	<summary class="cursor-pointer font-semibold">What a stories file looks like</summary>
	<pre class="mt-3 overflow-x-auto rounded-md bg-muted p-3 text-xs">{example}</pre>
	<dl class="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
		<dt class="font-medium">Finding the object</dt>
		<dd class="text-muted-foreground"><span class="font-mono">objectNumber</span>, or <span class="font-mono">accessionNumber</span> when there is no object number. <span class="font-mono">objectTitle</span> is optional: the dry run warns when it does not match.</dd>
		<dt class="font-medium">Adding or updating</dt>
		<dd class="text-muted-foreground">A story with an <span class="font-mono">id</span>, or with the same title as one the object already has, updates that story. Any other story is added. Loading the same file twice changes nothing.</dd>
		<dt class="font-medium">Visibility</dt>
		<dd class="text-muted-foreground">Public, Private or Restricted (with a <span class="font-mono">restrictedReason</span>). Each story has its own visibility, separate from its object.</dd>
		<dt class="font-medium">Never changed</dt>
		<dd class="text-muted-foreground">The objects themselves, and stories that are not in the file. Deleted and Exited objects cannot be given stories.</dd>
	</dl>
</details>

<section class="mt-4 rounded-xl border bg-card shadow-xs">
	<h2 class="border-b px-5 py-3 text-lg font-semibold">Recent stories imports</h2>
	{#if data.batches.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">No stories imported yet. Download the schema, or open the example above, to see the format.</p>
	{:else}
		<ul class="divide-y">
			{#each data.batches as b (b.id)}
				<li class="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
					<Badge variant={STATUS[b.status].variant}>{STATUS[b.status].label}</Badge>
					<a class="font-medium hover:underline" href="/admin/import/{b.id}">{b.filename}</a>
					<span class="text-muted-foreground">{b.status === 'imported' || b.status === 'undone' ? `${b.importedCount} stories added or changed` : `${b.rowCount} stories`}</span>
					<span class="ml-auto text-muted-foreground">{fmt(b.createdAt)}{b.createdByName ? `, ${b.createdByName}` : ''}</span>
				</li>
			{/each}
		</ul>
	{/if}
</section>
