<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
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
	import Camera from '@lucide/svelte/icons/camera';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Star from '@lucide/svelte/icons/star';
	import Upload from '@lucide/svelte/icons/upload';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	type M = RecordData['media'][number];
	let busy = $state(false);
	let editOpen = $state(false);
	let editing = $state<{ id: number; caption: string; altText: string; visibility: string; restrictedReasonId: string; rightsId: string; filename: string; kind: string } | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);
	let cameraInput = $state<HTMLInputElement | null>(null);
	let uploadForm = $state<HTMLFormElement | null>(null);

	function edit(m: M) {
		editing = {
			id: m.id,
			caption: m.caption ?? '',
			altText: m.altText ?? '',
			visibility: m.visibility,
			restrictedReasonId: m.restrictedReasonId ? String(m.restrictedReasonId) : '',
			rightsId: m.rightsId ? String(m.rightsId) : '',
			filename: m.originalFilename,
			kind: m.kind
		};
		editOpen = true;
	}
	const rightsLabel = (id: number | null) => data.rights.find((r) => r.id === id)?.licenceCode ?? data.rights.find((r) => r.id === id)?.label ?? null;
	const quiet = withToast();
</script>

<div class="grid gap-4">
	{#if !readOnly}
		<form
			bind:this={uploadForm}
			method="POST"
			action="?/upload"
			enctype="multipart/form-data"
			use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => uploadForm?.reset() })}
			class="flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-card p-5"
		>
			<input bind:this={fileInput} type="file" name="files" multiple accept={data.accept} class="sr-only" onchange={() => uploadForm?.requestSubmit()} aria-label="Choose files" />
			<input bind:this={cameraInput} type="file" name="files" accept="image/*" capture="environment" class="sr-only" onchange={() => uploadForm?.requestSubmit()} aria-label="Take a photo" />
			<Button onclick={() => fileInput?.click()} disabled={busy}><Upload /> {busy ? 'Uploading...' : 'Upload images, audio or video'}</Button>
			<Button variant="outline" class="md:hidden" onclick={() => cameraInput?.click()} disabled={busy}><Camera /> Take a photo</Button>
			<p class="text-sm text-muted-foreground">The first image becomes the primary image. New files take this object's visibility ({data.object.visibility === 'public' ? 'Public' : data.object.visibility === 'restricted' ? 'Restricted' : 'Private'}). Files are kept exactly as uploaded; smaller sizes are made for lists and the website.</p>
		</form>
	{/if}

	<div class="flex items-center justify-end gap-2 text-sm">
		<label class="flex items-center gap-2">
			<Switch checked={data.showRetired} onCheckedChange={(v) => goto(v ? '?tab=media&retired=1' : '?tab=media', { replace: true, reset: false })} aria-label="Show retired files" />
			Show retired
		</label>
	</div>

	{#if data.media.length === 0}
		<div class="rounded-xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
			No images or recordings yet. Upload a photo of the object so it is easy to recognise in lists.
		</div>
	{:else}
		<ul class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
			{#each data.media as m, i (m.id)}
				<li class="flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs {m.active ? '' : 'opacity-60'}">
					<div class="relative aspect-[4/3] bg-muted">
						{#if m.kind === 'image'}
							<img src="/admin/media/file/{m.id}/medium?v={m.derivativeStatus}" alt={m.altText ?? ''} class="size-full object-contain" loading="lazy" />
						{:else if m.kind === 'video'}
							<!-- svelte-ignore a11y_media_has_caption -->
							<video controls preload="none" src="/admin/media/file/{m.id}/original" poster={m.derivativeStatus === 'ready' ? `/admin/media/file/${m.id}/medium` : undefined} class="size-full"></video>
						{:else}
							<div class="flex size-full items-center justify-center p-4"><audio controls preload="none" src="/admin/media/file/{m.id}/original" class="w-full"></audio></div>
						{/if}
						{#if m.isPrimary}<Badge class="absolute top-2 left-2"><Star class="fill-current" /> Primary</Badge>{/if}
					</div>
					<div class="grid flex-1 gap-2 p-3 text-sm">
						<p class="truncate font-medium" title={m.originalFilename}>{m.caption || m.originalFilename}</p>
						<div class="flex flex-wrap gap-1">
							<VisibilityBadge value={m.visibility} />
							{#if rightsLabel(m.rightsId)}<Badge variant="outline">{rightsLabel(m.rightsId)}</Badge>{:else}<Badge variant="warning">No rights</Badge>{/if}
							{#if m.kind === 'image' && !m.altText}<Badge variant="warning">No alt text</Badge>{/if}
							{#if m.derivativeStatus === 'pending'}<Badge variant="secondary">{m.kind === 'video' ? 'Making poster' : 'Making sizes'}</Badge>{/if}
							{#if m.derivativeStatus === 'failed'}<Badge variant="destructive" title={m.derivativeError ?? ''}>Sizes failed</Badge>{/if}
							{#if !m.active}<Badge variant="outline">Retired</Badge>{/if}
						</div>
						{#if !readOnly}
							<div class="mt-auto flex flex-wrap items-center gap-1 pt-1">
								{#if m.active}
									<form method="POST" action="?/mediaMove" use:enhance={quiet} class="flex">
										<input type="hidden" name="mediaId" value={m.id} />
										<Button type="submit" name="direction" value="up" variant="ghost" size="icon" disabled={i === 0} aria-label="Move earlier"><ChevronLeft /></Button>
										<Button type="submit" name="direction" value="down" variant="ghost" size="icon" aria-label="Move later"><ChevronRight /></Button>
									</form>
									{#if m.kind === 'image' && !m.isPrimary}
										<form method="POST" action="?/mediaPrimary" use:enhance={quiet}>
											<input type="hidden" name="mediaId" value={m.id} />
											<Button type="submit" variant="ghost" size="sm"><Star /> Make primary</Button>
										</form>
									{/if}
									<Button variant="outline" size="sm" class="ml-auto" onclick={() => edit(m)}>Edit</Button>
								{:else}
									<form method="POST" action="?/mediaRestore" use:enhance={quiet} class="ml-auto">
										<input type="hidden" name="mediaId" value={m.id} />
										<Button type="submit" variant="outline" size="sm">Restore</Button>
									</form>
								{/if}
							</div>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<Sheet.Root bind:open={editOpen}>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">Edit file details</Sheet.Title>
		{#if editing}
			<p class="truncate text-sm text-muted-foreground">{editing.filename}</p>
			<form method="POST" action="?/mediaUpdate" use:enhance={withToast({ onSuccess: () => (editOpen = false) })} class="mt-4 grid gap-4">
				<input type="hidden" name="mediaId" value={editing.id} />
				<div class="grid gap-2">
					<Label for="m-caption">Caption</Label>
					<Input id="m-caption" name="caption" bind:value={editing.caption} />
				</div>
				<div class="grid gap-2">
					<Label for="m-alt">Alt text</Label>
					<Textarea id="m-alt" name="altText" rows={2} bind:value={editing.altText} />
					<p class="text-xs text-muted-foreground">Describe what the image shows for people using screen readers, for example "Blue and white teapot with a chipped spout".</p>
				</div>
				<div class="grid gap-2">
					<Label for="m-rights">Rights statement</Label>
					<NativeSelect class="w-full" id="m-rights" name="rightsId" bind:value={editing.rightsId}>
						<option value="">Not set</option>
						{#each data.rights as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
					</NativeSelect>
					<p class="text-xs text-muted-foreground">Who may reuse this image. Shown under it on the website.</p>
				</div>
				<div class="grid gap-2">
					<Label for="m-vis">Visibility</Label>
					<NativeSelect class="w-full" id="m-vis" name="visibility" bind:value={editing.visibility}>
						<option value="public">Public</option>
						<option value="private">Private (staff only)</option>
						<option value="restricted">Restricted (staff only, with a warning)</option>
					</NativeSelect>
					<p class="text-xs text-muted-foreground">A file is only published when both it and its object are Public.</p>
				</div>
				{#if editing.visibility === 'restricted'}
					<div class="grid gap-2">
						<Label for="m-reason">Reason</Label>
						<NativeSelect class="w-full" id="m-reason" name="restrictedReasonId" bind:value={editing.restrictedReasonId} required>
							<option value="">Choose a reason</option>
							{#each data.lookups.restricted_reason.filter((r) => r.active) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
						</NativeSelect>
					</div>
				{/if}
				<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
					<Button type="submit" variant="ghost" class="text-destructive" formaction="?/mediaRetire">Retire file</Button>
					<div class="flex gap-2">
						{#if editing.kind !== 'audio'}<Button type="submit" variant="outline" formaction="?/mediaRegenerate">{editing.kind === 'video' ? 'Make poster again' : 'Make sizes again'}</Button>{/if}
						<Button type="submit">Save</Button>
					</div>
				</div>
			</form>
		{/if}
	</Sheet.Content>
</Sheet.Root>
