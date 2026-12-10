<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { formatDateTime } from '#lib/format.ts';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import { HelpButton } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import Plus from '@lucide/svelte/icons/plus';
	import StoryEditor from './story-editor.svelte';
	import UserFieldInputs from '#lib/components/user-fields/user-field-inputs.svelte';
	import UserFieldValues from '#lib/components/user-fields/user-field-values.svelte';
	import { fieldsInSection, type UserFieldValues as Values } from '#lib/user-fields.ts';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	type S = RecordData['stories'][number];

	let open = $state(false);
	let editing = $state<{
		id: number | null;
		title: string;
		body: string;
		storyteller: string;
		sourceNote: string;
		featuredMediaId: string;
		visibility: string;
		restrictedReasonId: string;
		userFields: Values;
	} | null>(null);
	// Retired fields still show their values on the list; only active ones are on the form.
	const ufAll = (section: string) => fieldsInSection(data.storyFields, 'story', section);
	const ufForm = (section: string) => ufAll(section).filter((f) => f.active);

	const images = $derived(data.media.filter((m) => m.kind === 'image' && m.active));
	const objectPublic = $derived(data.object.visibility === 'public');

	function startNew() {
		editing = { id: null, title: '', body: '', storyteller: '', sourceNote: '', featuredMediaId: '', visibility: 'private', restrictedReasonId: '', userFields: {} };
		open = true;
	}
	function edit(s: S) {
		editing = {
			id: s.id,
			title: s.title,
			body: s.body,
			storyteller: s.storyteller ?? '',
			sourceNote: s.sourceNote ?? '',
			featuredMediaId: s.featuredMediaId ? String(s.featuredMediaId) : '',
			visibility: s.visibility,
			restrictedReasonId: s.restrictedReasonId ? String(s.restrictedReasonId) : '',
			userFields: s.userFields
		};
		open = true;
	}

	/** First few lines as plain text, for the list. */
	function excerpt(md: string) {
		const text = md
			.replace(/^#+\s*/gm, '')
			.replace(/^>\s?/gm, '')
			.replace(/^\s*([-*+]|\d+\.)\s+/gm, '')
			.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
			.replace(/[*_`]/g, '')
			.replace(/\s+/g, ' ')
			.trim();
		return text.length > 280 ? text.slice(0, 280).replace(/\s+\S*$/, '') + '...' : text;
	}
	const quiet = withToast();
</script>

<div class="grid gap-4">
	<div class="flex flex-wrap items-center gap-3">
		{#if !readOnly}<Button onclick={startNew}><Plus /> Add story</Button>{/if}
		<p class="text-sm text-muted-foreground">Memories, oral history and research about this object. Stories are Private until you make them Public.</p>
		<HelpButton helpTopic="object-stories" label="Help with stories" class="ml-auto" />
		<label class="flex items-center gap-2 text-sm">
			<Switch checked={data.showRetired} onCheckedChange={(v) => goto(v ? '?tab=stories&retired=1' : '?tab=stories', { replace: true, reset: false })} aria-label="Show retired stories" />
			Show retired
		</label>
	</div>

	{#if data.stories.length === 0}
		<div class="rounded-xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
			No stories yet. Add the memories and research that make this object special, for example how it was used or who it belonged to.
		</div>
	{:else}
		<ul class="grid gap-3">
			{#each data.stories as s, i (s.id)}
				<li class="flex gap-4 rounded-xl border bg-card p-4 shadow-xs {s.active ? '' : 'opacity-60'}">
					{#if s.featuredMediaId}
						<img src="/admin/media/file/{s.featuredMediaId}/thumb" alt="" class="hidden size-24 shrink-0 rounded-md bg-muted object-cover sm:block" loading="lazy" />
					{/if}
					<div class="grid min-w-0 flex-1 gap-1.5">
						<div class="flex flex-wrap items-center gap-2">
							<h3 class="font-semibold">{s.title}</h3>
							<VisibilityBadge value={s.visibility} />
							{#if s.visibility === 'public' && !objectPublic}<Badge variant="warning" title="A story is only published when the object is Public too.">Object not Public</Badge>{/if}
							{#if !s.active}<Badge variant="outline">Retired</Badge>{/if}
						</div>
						{#if s.storyteller}<p class="text-sm text-muted-foreground">{s.storyteller}</p>{/if}
						{#if s.body}<p class="text-sm">{excerpt(s.body)}</p>{/if}
						{#if data.storyFields.length}
							<dl class="grid gap-x-6 gap-y-2 sm:grid-cols-2">
								<UserFieldValues fields={[...ufAll('details'), ...ufAll('more')]} values={s.userFields} dateFormat={data.display.dateFormat} hideEmpty />
							</dl>
						{/if}
						<p class="text-xs text-muted-foreground">
							Last changed {formatDateTime(s.updatedAt, data.display.dateFormat, data.display.timeZone)}{s.updatedByFirst ? ` by ${s.updatedByFirst} ${s.updatedByLast}` : ''}
						</p>
					</div>
					{#if !readOnly}
						<div class="flex shrink-0 flex-col items-end gap-1">
							{#if s.active}
								<Button variant="outline" size="sm" onclick={() => edit(s)}>Edit</Button>
								<form method="POST" action="?/storyMove" use:enhance={quiet} class="flex">
									<input type="hidden" name="storyId" value={s.id} />
									<Button type="submit" name="direction" value="up" variant="ghost" size="icon" disabled={i === 0} aria-label="Move up"><ChevronUp /></Button>
									<Button type="submit" name="direction" value="down" variant="ghost" size="icon" aria-label="Move down"><ChevronDown /></Button>
								</form>
							{:else}
								<form method="POST" action="?/storyRestore" use:enhance={quiet}>
									<input type="hidden" name="storyId" value={s.id} />
									<Button type="submit" variant="outline" size="sm">Restore</Button>
								</form>
							{/if}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>

<Sheet.Root bind:open>
	<Sheet.Content class="w-full overflow-y-auto p-6 data-[side=right]:sm:max-w-2xl">
		<Sheet.Title class="text-lg font-semibold">{editing?.id ? 'Edit story' : 'Add story'}</Sheet.Title>
		{#if editing}
			{#key editing.id ?? 'new'}
				<form method="POST" action="?/storySave" use:enhance={withToast({ onSuccess: () => (open = false) })} class="grid gap-4">
					{#if editing.id}<input type="hidden" name="storyId" value={editing.id} />{/if}
					<div class="grid gap-2">
						<Label for="s-title">Title</Label>
						<Input id="s-title" name="title" bind:value={editing.title} required maxlength={200} />
					</div>
					<div class="grid gap-2">
						<Label for="s-teller">As told by <span class="font-normal text-muted-foreground">(optional)</span></Label>
						<Input id="s-teller" name="storyteller" bind:value={editing.storyteller} placeholder="For example: As told by the donor's granddaughter" />
						<p class="text-xs text-muted-foreground">Who told or wrote the story. Shown with it on the website.</p>
					</div>
					<UserFieldInputs fields={ufForm('details')} values={editing.userFields} dates={data.dates} columns={1} />
					<div class="grid gap-2">
						<span class="text-sm font-medium" id="s-body-label">Story</span>
						<StoryEditor bind:value={editing.body} labelledby="s-body-label" />
						<p class="text-xs text-muted-foreground">Use headings, bold, italics, lists, links and quotes. Saved as plain Markdown so it can be exported.</p>
					</div>
					<UserFieldInputs fields={ufForm('more')} values={editing.userFields} dates={data.dates} columns={1} />
					<div class="grid gap-2">
						<Label for="s-image">Featured image <span class="font-normal text-muted-foreground">(optional)</span></Label>
						{#if images.length}
							<NativeSelect class="w-full" id="s-image" name="featuredMediaId" bind:value={editing.featuredMediaId}>
								<option value="">None</option>
								{#each images as m (m.id)}<option value={String(m.id)}>{m.caption || m.originalFilename}{m.isPrimary ? ' (primary)' : ''}</option>{/each}
							</NativeSelect>
							{#if editing.featuredMediaId}<img src="/admin/media/file/{editing.featuredMediaId}/thumb" alt="" class="h-24 w-fit rounded-md bg-muted object-contain" />{/if}
							<p class="text-xs text-muted-foreground">Chosen from this object's images. On the website it shows only if the image is Public too.</p>
						{:else}
							<p class="text-sm text-muted-foreground">Add images on the Media tab to choose one here.</p>
						{/if}
					</div>
					<div class="grid gap-2">
						<Label for="s-source">Source note <span class="font-normal text-muted-foreground">(staff only)</span></Label>
						<Textarea id="s-source" name="sourceNote" rows={2} bind:value={editing.sourceNote} placeholder="For example: Recorded at the donor's home, 2026-03-14" />
					</div>
					<div class="grid gap-2">
						<Label for="s-vis">Visibility</Label>
						<NativeSelect class="w-full" id="s-vis" name="visibility" bind:value={editing.visibility}>
							<option value="private">Private (staff only)</option>
							<option value="public">Public</option>
							<option value="restricted">Restricted (staff only, with a warning)</option>
						</NativeSelect>
						<p class="text-xs text-muted-foreground">A story is only published when both it and its object are Public.</p>
					</div>
					{#if editing.visibility === 'restricted'}
						<div class="grid gap-2">
							<Label for="s-reason">Reason</Label>
							<NativeSelect class="w-full" id="s-reason" name="restrictedReasonId" bind:value={editing.restrictedReasonId} required>
								<option value="">Choose a reason</option>
								{#each data.lookups.restricted_reason.filter((r) => r.active) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
							</NativeSelect>
						</div>
					{/if}
					<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
						{#if editing.id}
							<Button type="submit" variant="ghost" class="text-destructive" formaction="?/storyRetire" formnovalidate>Retire story</Button>
						{:else}<span></span>{/if}
						<div class="flex gap-2">
							<Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
							<Button type="submit">Save story</Button>
						</div>
					</div>
				</form>
			{/key}
		{/if}
	</Sheet.Content>
</Sheet.Root>
