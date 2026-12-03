<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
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
	import Download from '@lucide/svelte/icons/download';
	import Eye from '@lucide/svelte/icons/eye';
	import FileIcon from '@lucide/svelte/icons/file';
	import FileImage from '@lucide/svelte/icons/file-image';
	import FileSpreadsheet from '@lucide/svelte/icons/file-spreadsheet';
	import FileText from '@lucide/svelte/icons/file-text';
	import Presentation from '@lucide/svelte/icons/presentation';
	import Upload from '@lucide/svelte/icons/upload';
	import PdfViewer from './pdf-viewer.svelte';
	import type { RecordData } from './types.ts';

	let { data, readOnly }: { data: RecordData; readOnly: boolean } = $props();
	type A = RecordData['attachments'][number];

	let busy = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);
	let uploadForm = $state<HTMLFormElement | null>(null);
	let editOpen = $state(false);
	let editing = $state<{ id: number; title: string; description: string; visibility: string; restrictedReasonId: string; filename: string; isPdf: boolean } | null>(null);
	let viewer = $state<{ open: boolean; id: number; title: string }>({ open: false, id: 0, title: '' });
	const objectPublic = $derived(data.object.visibility === 'public');

	const isPdf = (a: A) => a.mime === 'application/pdf';
	const isImage = (a: A) => a.mime.startsWith('image/') && a.mime !== 'image/tiff';
	const ext = (name: string) => (/\.([^.]+)$/.exec(name)?.[1] ?? '').toUpperCase();
	function iconFor(a: A) {
		if (a.mime.startsWith('image/')) return FileImage;
		if (/sheet|excel|csv/.test(a.mime)) return FileSpreadsheet;
		if (/presentation|powerpoint/.test(a.mime)) return Presentation;
		if (/pdf|word|text|rtf|opendocument\.text/.test(a.mime)) return FileText;
		return FileIcon;
	}
	function size(n: number) {
		if (n < 1024) return `${n} B`;
		if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
		return `${(n / 1024 / 1024).toFixed(1)} MB`;
	}
	function edit(a: A) {
		editing = {
			id: a.id,
			title: a.title,
			description: a.description ?? '',
			visibility: a.visibility,
			restrictedReasonId: a.restrictedReasonId ? String(a.restrictedReasonId) : '',
			filename: a.originalFilename,
			isPdf: isPdf(a)
		};
		editOpen = true;
	}

	// Previews are made in the background; check again shortly while any are pending.
	$effect(() => {
		if (!data.attachments.some((a) => a.previewStatus === 'pending')) return;
		const t = setTimeout(() => invalidateAll(), 3000);
		return () => clearTimeout(t);
	});
	const quiet = withToast();
</script>

<div class="grid gap-4">
	{#if !readOnly}
		<form
			bind:this={uploadForm}
			method="POST"
			action="?/attachmentUpload"
			enctype="multipart/form-data"
			use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => uploadForm?.reset() })}
			class="flex flex-wrap items-center gap-3 rounded-xl border border-dashed bg-card p-5"
		>
			<input bind:this={fileInput} type="file" name="files" multiple accept={data.attachmentAccept} class="sr-only" onchange={() => uploadForm?.requestSubmit()} aria-label="Choose documents" />
			<Button onclick={() => fileInput?.click()} disabled={busy}><Upload /> {busy ? 'Uploading...' : 'Attach documents'}</Button>
			<p class="text-sm text-muted-foreground">Deeds of gift, receipts, condition reports, letters and research notes. PDF, Word, spreadsheets, text or scans. Kept exactly as uploaded and Private by default.</p>
		</form>
	{/if}

	<div class="flex items-center justify-end gap-3 text-sm">
		<HelpButton helpTopic="object-attachments" label="Help with attachments" />
		<label class="flex items-center gap-2">
			<Switch checked={data.showRetired} onCheckedChange={(v) => goto(v ? '?tab=attachments&retired=1' : '?tab=attachments', { replace: true, reset: false })} aria-label="Show retired documents" />
			Show retired
		</label>
	</div>

	{#if data.attachments.length === 0}
		<div class="rounded-xl border bg-card px-6 py-10 text-center text-sm text-muted-foreground">
			No documents attached. Keep the paperwork for this object here, such as the deed of gift or a condition report, so it stays with the record.
		</div>
	{:else}
		<ul class="grid gap-3">
			{#each data.attachments as a (a.id)}
				{@const Icon = iconFor(a)}
				<li class="flex flex-wrap gap-4 rounded-xl border bg-card p-4 shadow-xs sm:flex-nowrap {a.active ? '' : 'opacity-60'}">
					<button
						type="button"
						class="flex h-28 w-24 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted"
						onclick={() => (isPdf(a) ? (viewer = { open: true, id: a.id, title: a.title }) : window.open(`/admin/attachments/${a.id}/file${isImage(a) ? '' : '?download=1'}`, '_blank'))}
						aria-label="Open {a.title}"
					>
						{#if isPdf(a) && a.previewStatus === 'ready'}
							<img src="/admin/attachments/{a.id}/preview" alt="" class="size-full object-cover object-top" loading="lazy" />
						{:else if isImage(a)}
							<img src="/admin/attachments/{a.id}/file" alt="" class="size-full object-cover" loading="lazy" />
						{:else}
							<span class="flex flex-col items-center gap-1 text-muted-foreground"><Icon class="size-8" /><span class="text-xs font-medium">{ext(a.originalFilename)}</span></span>
						{/if}
					</button>
					<div class="grid min-w-0 flex-1 content-start gap-1.5">
						<div class="flex flex-wrap items-center gap-2">
							<h3 class="font-semibold break-words">{a.title}</h3>
							<VisibilityBadge value={a.visibility} />
							{#if a.visibility === 'public' && !objectPublic}<Badge variant="warning" title="A document is only published when the object is Public too.">Object not Public</Badge>{/if}
							{#if a.previewStatus === 'pending'}<Badge variant="secondary">Making preview</Badge>{/if}
							{#if a.previewStatus === 'failed'}<Badge variant="warning">No preview</Badge>{/if}
							{#if !a.active}<Badge variant="outline">Retired</Badge>{/if}
						</div>
						{#if a.description}<p class="text-sm whitespace-pre-line">{a.description}</p>{/if}
						<p class="text-xs text-muted-foreground">
							<span class="break-all">{a.originalFilename}</span>, {size(a.size)}{a.pageCount ? `, ${a.pageCount} page${a.pageCount === 1 ? '' : 's'}` : ''}. Added {formatDateTime(a.createdAt, data.display.dateFormat, data.display.timeZone)}{a.createdByFirst ? ` by ${a.createdByFirst} ${a.createdByLast}` : ''}.
						</p>
					</div>
					<div class="flex w-full shrink-0 flex-wrap items-start gap-1 sm:w-auto sm:flex-col sm:items-end">
						{#if isPdf(a)}
							<Button variant="outline" size="sm" onclick={() => (viewer = { open: true, id: a.id, title: a.title })}><Eye /> View</Button>
						{/if}
						<Button variant="ghost" size="sm" href="/admin/attachments/{a.id}/file?download=1"><Download /> Download</Button>
						{#if !readOnly}
							{#if a.active}
								<Button variant="ghost" size="sm" onclick={() => edit(a)}>Edit</Button>
							{:else}
								<form method="POST" action="?/attachmentRestore" use:enhance={quiet}>
									<input type="hidden" name="attachmentId" value={a.id} />
									<Button type="submit" variant="outline" size="sm">Restore</Button>
								</form>
							{/if}
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<PdfViewer bind:open={viewer.open} url="/admin/attachments/{viewer.id}/file" downloadUrl="/admin/attachments/{viewer.id}/file?download=1" title={viewer.title} />

<Sheet.Root bind:open={editOpen}>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">Edit document details</Sheet.Title>
		{#if editing}
			<p class="truncate text-sm text-muted-foreground">{editing.filename}</p>
			<form method="POST" action="?/attachmentUpdate" use:enhance={withToast({ onSuccess: () => (editOpen = false) })} class="grid gap-4">
				<input type="hidden" name="attachmentId" value={editing.id} />
				<div class="grid gap-2">
					<Label for="a-title">Title</Label>
					<Input id="a-title" name="title" bind:value={editing.title} required maxlength={200} />
					<p class="text-xs text-muted-foreground">For example "Deed of gift" or "Condition report 2026".</p>
				</div>
				<div class="grid gap-2">
					<Label for="a-desc">Description <span class="font-normal text-muted-foreground">(optional)</span></Label>
					<Textarea id="a-desc" name="description" rows={3} bind:value={editing.description} />
				</div>
				<div class="grid gap-2">
					<Label for="a-vis">Visibility</Label>
					<NativeSelect class="w-full" id="a-vis" name="visibility" bind:value={editing.visibility}>
						<option value="private">Private (staff only)</option>
						<option value="public">Public</option>
						<option value="restricted">Restricted (staff only, with a warning)</option>
					</NativeSelect>
					<p class="text-xs text-muted-foreground">A Public document on a Public object can be downloaded from the website. Check it holds no personal details first.</p>
				</div>
				{#if editing.visibility === 'restricted'}
					<div class="grid gap-2">
						<Label for="a-reason">Reason</Label>
						<NativeSelect class="w-full" id="a-reason" name="restrictedReasonId" bind:value={editing.restrictedReasonId} required>
							<option value="">Choose a reason</option>
							{#each data.lookups.restricted_reason.filter((r) => r.active) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
						</NativeSelect>
					</div>
				{/if}
				<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
					<Button type="submit" variant="ghost" class="text-destructive" formaction="?/attachmentRetire" formnovalidate>Retire document</Button>
					<div class="flex gap-2">
						{#if editing.isPdf}<Button type="submit" variant="outline" formaction="?/attachmentPreview" formnovalidate>Make preview again</Button>{/if}
						<Button type="submit">Save</Button>
					</div>
				</div>
			</form>
		{/if}
	</Sheet.Content>
</Sheet.Root>
