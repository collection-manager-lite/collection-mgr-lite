<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { DataTable, type DataColumn } from '#lib/components/data-table/index.ts';
	import StoryEditor from '#lib/components/record/story-editor.svelte';
	import UserFieldInputs from '#lib/components/user-fields/user-field-inputs.svelte';
	import { fieldsInSection, type UserFieldValues } from '#lib/user-fields.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import ConfirmDialog from '#lib/components/records/confirm-dialog.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import VisibilityDialog from '#lib/components/records/visibility-dialog.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Selection } from '#lib/selection.svelte.ts';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDateTime } from '#lib/format.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import Upload from '@lucide/svelte/icons/upload';

	let { data } = $props();
	type Row = (typeof data.list.rows)[number];
	interface Candidate {
		id: number;
		objectNumber: string;
		accessionNumber: string | null;
		title: string;
		visibility: string;
		primaryMediaId: number | null;
		stories: number;
	}
	interface Image {
		id: number;
		caption: string | null;
		originalFilename: string;
		isPrimary: boolean;
	}

	// Selected stories, for bulk actions. Cleared when switching between active and retired.
	const sel = new Selection();
	const rowIds = $derived(data.list.rows.map((r) => r.id));
	let visOpen = $state(false);
	let retireOpen = $state(false);
	let restoreOpen = $state(false);
	const selLabel = $derived(`${sel.count} ${sel.count === 1 ? 'story' : 'stories'}`);

	const columns: DataColumn<Row>[] = [
		{ id: 'select', header: 'Select', srOnly: true, customHead: true, sortable: false, hideable: false, cellClass: 'w-10' },
		{ id: 'object', header: 'Object', filter: 'text', hideable: false, cellClass: 'whitespace-nowrap' },
		{ id: 'objectTitle', header: 'Object title', filter: 'text', class: 'hidden lg:table-cell', cellClass: 'max-w-48 truncate' },
		{ id: 'title', header: 'Story', filter: 'text', hideable: false, cellClass: 'min-w-56 max-w-96 whitespace-normal' },
		{ id: 'storyteller', header: 'As told by', filter: 'text', class: 'hidden xl:table-cell', cellClass: 'max-w-40 truncate' },
		{
			id: 'visibility',
			header: 'Visibility',
			filter: 'select',
			options: [
				{ value: 'public', label: 'Public' },
				{ value: 'private', label: 'Private' },
				{ value: 'restricted', label: 'Restricted' }
			]
		},
		{ id: 'updated', header: 'Last changed', filter: 'date', class: 'hidden 2xl:table-cell', cellClass: 'whitespace-nowrap' },
		{ id: 'open', header: 'Edit', srOnly: true, cellClass: 'text-right' }
	];

	const fmt = (d: Date | string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);
	const quiet = withToast();

	// The add and edit sheet
	let open = $state(false);
	let editing = $state<{
		id: number | null;
		object: Candidate | null;
		objectReadOnly: boolean;
		title: string;
		body: string;
		storyteller: string;
		sourceNote: string;
		featuredMediaId: string;
		visibility: string;
		restrictedReasonId: string;
		userFields: UserFieldValues;
	} | null>(null);
	const ufForm = (section: string) => fieldsInSection(data.storyFields, 'story', section).filter((f) => f.active);
	let images = $state<Image[]>([]);

	// The object picker (new stories only)
	let q = $state('');
	let found = $state<Candidate[]>([]);
	let more = $state(false);
	let searching = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seq = 0;

	async function search(term: string) {
		const mine = ++seq;
		searching = true;
		try {
			const res = await fetch(`/admin/stories/objects?q=${encodeURIComponent(term)}`);
			if (mine !== seq || !res.ok) return;
			const r = (await res.json()) as { rows: Candidate[]; more: boolean };
			found = r.rows;
			more = r.more;
		} finally {
			if (mine === seq) searching = false;
		}
	}
	function onSearch() {
		clearTimeout(timer);
		timer = setTimeout(() => search(q), 250);
	}
	async function loadImages(objectId: number) {
		images = [];
		const res = await fetch(`/admin/stories/images?object=${objectId}`);
		if (res.ok) images = (await res.json()) as Image[];
	}
	function choose(c: Candidate | null) {
		if (!editing) return;
		editing.object = c;
		editing.featuredMediaId = '';
		if (c) loadImages(c.id);
		else {
			images = [];
			q = '';
			search('');
		}
	}

	function startNew() {
		editing = { id: null, object: null, objectReadOnly: false, title: '', body: '', storyteller: '', sourceNote: '', featuredMediaId: '', visibility: 'private', restrictedReasonId: '', userFields: {} };
		images = [];
		q = '';
		search('');
		open = true;
	}
	function edit(r: Row) {
		editing = {
			id: r.id,
			object: { id: r.objectId, objectNumber: r.objectNumber, accessionNumber: r.accessionNumber, title: r.objectTitle, visibility: r.objectVisibility, primaryMediaId: null, stories: 0 },
			objectReadOnly: r.objectStatus === 'exited',
			title: r.title,
			body: r.body,
			storyteller: r.storyteller ?? '',
			sourceNote: r.sourceNote ?? '',
			featuredMediaId: r.featuredMediaId ? String(r.featuredMediaId) : '',
			visibility: r.visibility,
			restrictedReasonId: r.restrictedReasonId ? String(r.restrictedReasonId) : '',
			userFields: r.userFields
		};
		loadImages(r.objectId);
		open = true;
	}

	// Opening the page with ?new=1 starts a new story straight away (the dashboard card links here).
	$effect(() => {
		if (page.url.searchParams.get('new') === '1' && !open) {
			startNew();
			const u = new URL(page.url.href);
			u.searchParams.delete('new');
			goto(u.pathname + u.search, { replace: true, reset: false });
		}
	});

	/** First line or two as plain text, for the list. */
	function excerpt(md: string) {
		const text = md
			.replace(/^#+\s*.*$/m, '')
			.replace(/^>\s?/gm, '')
			.replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
			.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
			.replace(/[*_`]/g, '')
			.replace(/\s+/g, ' ')
			.trim();
		return text.length > 140 ? text.slice(0, 140).replace(/\s+\S*$/, '') + '...' : text;
	}
	function toggleRetired(v: boolean) {
		sel.clear();
		const u = new URL(page.url.href);
		if (v) u.searchParams.set('retired', '1');
		else u.searchParams.delete('retired');
		u.searchParams.delete('page');
		goto(u.pathname + u.search, { reset: false });
	}
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stories' }]} />
<PageHeader title="Stories" description="Memories, oral history and research about objects, all in one place." helpTopic="stories">
	{#snippet actions()}
		<Button variant="outline" href="/admin/import/stories"><Upload /> Import stories</Button>
		<Button onclick={startNew}><Plus /> Add story</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="stories">
	Every story about every object. Add a story by choosing its object, or edit and retire stories here without opening each record. Stories are Private until you make them Public, and reach the website only when their object is Public too.
</IntroBanner>

<section class="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card p-4 text-sm shadow-xs">
	<span><strong class="tabular-nums">{data.counts.total}</strong> stories about <strong class="tabular-nums">{data.counts.objects}</strong> objects</span>
	<span><strong class="tabular-nums">{data.counts.published}</strong> on the website</span>
	{#if data.counts.hidden}
		<span class="text-warning" title="These stories are Public, but their objects are not, so they are not published.">{data.counts.hidden} Public {data.counts.hidden === 1 ? 'story is' : 'stories are'} waiting for {data.counts.hidden === 1 ? 'its object' : 'their objects'} to be Public</span>
	{/if}
	<label class="ml-auto flex items-center gap-2">
		<Switch checked={data.retired} onCheckedChange={toggleRetired} aria-label="Show retired stories instead" />
		Show retired
	</label>
</section>

{#snippet head({ id }: { id: string })}
	{#if id === 'select'}
		<Checkbox checked={sel.allOn(rowIds)} indeterminate={sel.someOn(rowIds)} onCheckedChange={(v) => sel.setAll(rowIds, !!v)} aria-label="Select all stories on this page" />
	{/if}
{/snippet}

{#snippet cell({ row: r, id }: { row: Row; id: string })}
	{#if id === 'select'}<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.title}" />
	{:else if id === 'object'}
		<a href="/admin/objects/{r.objectNumber}?tab=stories" class="hover:underline">
			{#if r.accessionNumber}<span class="font-mono">{r.accessionNumber}</span><br /><span class="text-xs text-muted-foreground">{r.objectNumber}</span>{:else}<span class="font-mono">{r.objectNumber}</span>{/if}
		</a>
	{:else if id === 'objectTitle'}{r.objectTitle}
	{:else if id === 'title'}
		<button type="button" class="text-left font-medium hover:underline" onclick={() => edit(r)}>{r.title}</button>
		{#if r.body}<p class="line-clamp-2 text-xs text-muted-foreground">{excerpt(r.body)}</p>{/if}
	{:else if id === 'storyteller'}{r.storyteller ?? ''}
	{:else if id === 'visibility'}
		<div class="flex flex-wrap gap-1">
			<VisibilityBadge value={r.visibility} />
			{#if r.visibility === 'public' && r.objectVisibility !== 'public'}<Badge variant="warning" title="A story is only published when the object is Public too.">Object not Public</Badge>{/if}
		</div>
	{:else if id === 'updated'}{fmt(r.updatedAt)}
	{:else if id === 'open'}
		{#if r.active}
			<Button variant="outline" size="sm" onclick={() => edit(r)}>Edit</Button>
		{:else}
			<form method="POST" action="?/restore" use:enhance={quiet}>
				<input type="hidden" name="storyId" value={r.id} />
				<Button type="submit" variant="outline" size="sm">Restore</Button>
			</form>
		{/if}
	{/if}
{/snippet}

{#snippet mobile(rows: Row[])}
	<ul class="grid gap-3">
		{#each rows as r (r.id)}
			<li class="grid gap-1 rounded-xl border bg-card p-4 shadow-xs">
				<div class="flex flex-wrap items-center gap-2">
					<Checkbox checked={sel.has(r.id)} onCheckedChange={(v) => sel.toggle(r.id, !!v)} aria-label="Select {r.title}" />
					<button type="button" class="text-left font-semibold hover:underline" onclick={() => (r.active ? edit(r) : null)}>{r.title}</button>
					<VisibilityBadge value={r.visibility} />
				</div>
				<a href="/admin/objects/{r.objectNumber}?tab=stories" class="text-sm text-muted-foreground hover:underline"><span class="font-mono">{r.accessionNumber ?? r.objectNumber}</span> {r.objectTitle}</a>
				{#if r.body}<p class="line-clamp-2 text-sm">{excerpt(r.body)}</p>{/if}
				{#if !r.active}
					<form method="POST" action="?/restore" use:enhance={quiet}>
						<input type="hidden" name="storyId" value={r.id} />
						<Button type="submit" variant="outline" size="sm">Restore</Button>
					</form>
				{/if}
			</li>
		{/each}
	</ul>
{/snippet}

<div class="rounded-xl border bg-card shadow-xs">
	{#if sel.count > 0}
		<div class="flex flex-wrap items-center gap-2 border-b bg-accent/50 px-4 py-2.5 text-sm">
			<span class="font-medium">{selLabel} selected</span>
			{#if data.retired}
				<Button variant="outline" size="sm" onclick={() => (restoreOpen = true)}>Restore</Button>
			{:else}
				<Button variant="outline" size="sm" onclick={() => (visOpen = true)}>Change visibility</Button>
				<Button variant="outline" size="sm" class="text-destructive" onclick={() => (retireOpen = true)}>Retire</Button>
			{/if}
			<Button variant="ghost" size="sm" onclick={() => sel.clear()}>Clear</Button>
		</div>
	{/if}
	<DataTable id="stories{data.retired ? '-retired' : ''}" {columns} rows={data.list.rows} rowKey={(r) => r.id} {cell} {head} {mobile} server={data.list} remember={['retired']} noun="stories">
		{#snippet empty()}
			<EmptyState title={data.retired ? 'No retired stories' : 'No stories yet'}>
				{#snippet children()}{data.retired
						? 'Stories you retire show here, so you can restore them.'
						: 'Add the memories and research that make objects special, for example how an object was used or who it belonged to. Press Add story and choose the object, or import a file of stories.'}{/snippet}
				{#snippet actions()}{#if !data.retired}<Button onclick={startNew}><Plus /> Add story</Button>{/if}{/snippet}
			</EmptyState>
		{/snippet}
	</DataTable>
</div>

<VisibilityDialog
	bind:open={visOpen}
	ids={sel.ids}
	reasons={data.reasons}
	name="bulkVisibility"
	noun={['story', 'stories']}
	description="A Public story reaches the website only when its object is Public too. Private and Restricted stories stay staff only. Stories on Deleted or Exited objects are left as they are."
	ondone={() => sel.clear()}
/>
<ConfirmDialog
	bind:open={retireOpen}
	ids={sel.ids}
	action="?/bulkRetire"
	title="Retire {selLabel}?"
	description="Retired stories leave the object's Stories tab and the website at the next publish. Nothing is deleted: turn on Show retired to see them and restore them later."
	confirm="Retire {selLabel}"
	destructive
	ondone={() => sel.clear()}
/>
<ConfirmDialog
	bind:open={restoreOpen}
	ids={sel.ids}
	action="?/bulkRestore"
	title="Restore {selLabel}?"
	description="Restored stories go back on their objects with the visibility they had. Public ones reach the website at the next publish."
	confirm="Restore {selLabel}"
	ondone={() => sel.clear()}
/>

<Sheet.Root bind:open>
	<Sheet.Content class="w-full overflow-y-auto p-6 data-[side=right]:sm:max-w-2xl">
		<Sheet.Title class="text-lg font-semibold">{editing?.id ? 'Edit story' : 'Add story'}</Sheet.Title>
		{#if editing}
			{#key editing.id ?? 'new'}
				<form method="POST" action="?/save" use:enhance={withToast({ onSuccess: () => (open = false) })} class="grid gap-4">
					{#if editing.id}<input type="hidden" name="storyId" value={editing.id} />{/if}
					<div class="grid gap-2">
						<span class="text-sm font-medium" id="st-object-label">Object</span>
						{#if editing.object}
							<input type="hidden" name="objectId" value={editing.object.id} />
							<div class="flex items-center gap-3 rounded-md border p-2" aria-labelledby="st-object-label">
								<div class="min-w-0 flex-1 text-sm">
									<p class="truncate font-medium">{editing.object.title}</p>
									<p class="font-mono text-xs text-muted-foreground">{editing.object.accessionNumber ?? editing.object.objectNumber}</p>
								</div>
								{#if !editing.id}<Button type="button" variant="ghost" size="sm" onclick={() => choose(null)}>Change</Button>{/if}
							</div>
							{#if editing.object.visibility !== 'public'}<p class="text-xs text-muted-foreground">This object is not Public, so its stories stay off the website until it is.</p>{/if}
						{:else}
							<Input type="search" bind:value={q} oninput={onSearch} placeholder="Search by object number, accession number or title" aria-labelledby="st-object-label" />
							<ul class="max-h-72 divide-y overflow-y-auto rounded-md border" aria-busy={searching}>
								{#each found as c (c.id)}
									<li>
										<button type="button" class="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-muted" onclick={() => choose(c)}>
											<Thumb mediaId={c.primaryMediaId} class="size-10" />
											<span class="min-w-0 flex-1">
												<span class="block truncate font-medium">{c.title}</span>
												<span class="font-mono text-xs text-muted-foreground">{c.accessionNumber ?? c.objectNumber}</span>
											</span>
											{#if c.stories}<span class="text-xs text-muted-foreground">{c.stories} {c.stories === 1 ? 'story' : 'stories'}</span>{/if}
										</button>
									</li>
								{:else}
									<li class="px-3 py-6 text-center text-sm text-muted-foreground">{searching ? 'Searching...' : 'No objects match. Deleted and Exited objects cannot be given new stories.'}</li>
								{/each}
							</ul>
							{#if more}<p class="text-xs text-muted-foreground">Showing the first {found.length}. Type more of the number or title to narrow the list.</p>{/if}
						{/if}
					</div>
					{#if editing.object}
						<div class="grid gap-2">
							<Label for="st-title">Title</Label>
							<Input id="st-title" name="title" bind:value={editing.title} required maxlength={200} />
						</div>
						<div class="grid gap-2">
							<Label for="st-teller">As told by <span class="font-normal text-muted-foreground">(optional)</span></Label>
							<Input id="st-teller" name="storyteller" bind:value={editing.storyteller} placeholder="For example: As told by the donor's granddaughter" />
							<p class="text-xs text-muted-foreground">Who told or wrote the story. Shown with it on the website.</p>
						</div>
						<UserFieldInputs fields={ufForm('details')} values={editing.userFields} dates={data.dates} columns={1} />
						<div class="grid gap-2">
							<span class="text-sm font-medium" id="st-body-label">Story</span>
							<StoryEditor bind:value={editing.body} labelledby="st-body-label" />
							<p class="text-xs text-muted-foreground">Use headings, bold, italics, lists, links and quotes. Saved as plain Markdown so it can be exported.</p>
						</div>
						<UserFieldInputs fields={ufForm('more')} values={editing.userFields} dates={data.dates} columns={1} />
						<div class="grid gap-2">
							<Label for="st-image">Featured image <span class="font-normal text-muted-foreground">(optional)</span></Label>
							{#if images.length}
								<NativeSelect class="w-full" id="st-image" name="featuredMediaId" bind:value={editing.featuredMediaId}>
									<option value="">None</option>
									{#each images as m (m.id)}<option value={String(m.id)}>{m.caption || m.originalFilename}{m.isPrimary ? ' (primary)' : ''}</option>{/each}
								</NativeSelect>
								{#if editing.featuredMediaId}<img src="/admin/media/file/{editing.featuredMediaId}/thumb" alt="" class="h-24 w-fit rounded-md bg-muted object-contain" />{/if}
								<p class="text-xs text-muted-foreground">Chosen from the object's images. On the website it shows only if the image is Public too.</p>
							{:else}
								<p class="text-sm text-muted-foreground">This object has no images yet. Add them on its Media tab to choose one here.</p>
							{/if}
						</div>
						<div class="grid gap-2">
							<Label for="st-source">Source note <span class="font-normal text-muted-foreground">(staff only)</span></Label>
							<Textarea id="st-source" name="sourceNote" rows={2} bind:value={editing.sourceNote} placeholder="For example: Recorded at the donor's home, 2026-03-14" />
						</div>
						<div class="grid gap-2">
							<Label for="st-vis">Visibility</Label>
							<NativeSelect class="w-full" id="st-vis" name="visibility" bind:value={editing.visibility}>
								<option value="private">Private (staff only)</option>
								<option value="public">Public</option>
								<option value="restricted">Restricted (staff only, with a warning)</option>
							</NativeSelect>
							<p class="text-xs text-muted-foreground">A story is only published when both it and its object are Public.</p>
						</div>
						{#if editing.visibility === 'restricted'}
							<div class="grid gap-2">
								<Label for="st-reason">Reason</Label>
								<NativeSelect class="w-full" id="st-reason" name="restrictedReasonId" bind:value={editing.restrictedReasonId} required>
									<option value="">Choose a reason</option>
									{#each data.reasons.filter((r) => r.active) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
								</NativeSelect>
							</div>
						{/if}
					{/if}
					<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
						{#if editing.id}
							<Button type="submit" variant="ghost" class="text-destructive" formaction="?/retire" formnovalidate>Retire story</Button>
						{:else}<span></span>{/if}
						<div class="flex gap-2">
							<Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
							<Button type="submit" disabled={!editing.object}>Save story</Button>
						</div>
					</div>
				</form>
			{/key}
		{/if}
	</Sheet.Content>
</Sheet.Root>
