<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto, invalidateAll } from '$app/navigation';
	import PdfViewer from '#lib/components/record/pdf-viewer.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import Download from '@lucide/svelte/icons/download';
	import Eye from '@lucide/svelte/icons/eye';
	import FileText from '@lucide/svelte/icons/file-text';
	import Upload from '@lucide/svelte/icons/upload';

	interface Doc {
		id: number;
		title: string;
		description: string | null;
		originalFilename: string;
		mime: string;
		size: number;
		previewStatus: string;
		pageCount: number | null;
		active: boolean;
		createdAt: Date | string;
		createdByFirst: string | null;
		createdByLast: string | null;
	}

	/** Loan documents: the signed agreement, condition and facility reports, insurance certificates. Always staff only. */
	let {
		data,
		readOnly
	}: { data: { documents: Doc[]; attachmentAccept: string; showRetired: boolean; display: { dateFormat: string; timeZone: string } }; readOnly: boolean } = $props();

	let busy = $state(false);
	let fileInput = $state<HTMLInputElement | null>(null);
	let uploadForm = $state<HTMLFormElement | null>(null);
	let editOpen = $state(false);
	let editing = $state<{ id: number; title: string; description: string; filename: string; isPdf: boolean } | null>(null);
	let viewer = $state({ open: false, id: 0, title: '' });
	const isPdf = (d: Doc) => d.mime === 'application/pdf';
	const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
	const quiet = withToast();

	$effect(() => {
		if (!data.documents.some((d) => d.previewStatus === 'pending')) return;
		const t = setTimeout(() => invalidateAll(), 3000);
		return () => clearTimeout(t);
	});
</script>

<section class="rounded-xl border bg-card shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-2 border-b p-4">
		<div>
			<h2 class="text-lg font-semibold">Documents ({data.documents.filter((d) => d.active).length})</h2>
			<p class="text-xs text-muted-foreground">The signed agreement, condition reports, facility report, insurance certificate. Always staff only.</p>
		</div>
		<div class="flex items-center gap-3">
			<label class="flex items-center gap-2 text-sm">
				<Switch checked={data.showRetired} onCheckedChange={(v) => goto(v ? '?retired=1' : '?', { replace: true, reset: false })} aria-label="Show retired documents" />
				Show retired
			</label>
			{#if !readOnly}
				<form bind:this={uploadForm} method="POST" action="?/docUpload" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => uploadForm?.reset() })}>
					<input bind:this={fileInput} type="file" name="files" multiple accept={data.attachmentAccept} class="sr-only" onchange={() => uploadForm?.requestSubmit()} aria-label="Choose documents" />
					<Button onclick={() => fileInput?.click()} disabled={busy}><Upload /> {busy ? 'Uploading...' : 'Attach documents'}</Button>
				</form>
			{/if}
		</div>
	</div>
	{#if data.documents.length === 0}
		<p class="px-4 py-8 text-center text-sm text-muted-foreground">No documents yet. Print the agreement, have it signed, then attach the scan here with any condition reports.</p>
	{:else}
		<ul class="divide-y">
			{#each data.documents as d (d.id)}
				<li class="flex flex-wrap items-center gap-3 px-4 py-3 {d.active ? '' : 'opacity-60'}">
					<button
						type="button"
						class="flex h-16 w-12 shrink-0 items-center justify-center overflow-hidden rounded border bg-muted"
						onclick={() => (isPdf(d) ? (viewer = { open: true, id: d.id, title: d.title }) : window.open(`/admin/attachments/${d.id}/file?download=1`, '_blank'))}
						aria-label="Open {d.title}"
					>
						{#if isPdf(d) && d.previewStatus === 'ready'}<img src="/admin/attachments/{d.id}/preview" alt="" class="size-full object-cover object-top" loading="lazy" />
						{:else}<FileText class="size-6 text-muted-foreground" />{/if}
					</button>
					<div class="grid min-w-0 flex-1 gap-0.5">
						<p class="flex flex-wrap items-center gap-2 font-medium">
							{d.title}
							{#if d.previewStatus === 'pending'}<Badge variant="secondary">Making preview</Badge>{/if}
							{#if !d.active}<Badge variant="outline">Retired</Badge>{/if}
						</p>
						{#if d.description}<p class="text-sm whitespace-pre-line">{d.description}</p>{/if}
						<p class="text-xs text-muted-foreground">
							<span class="break-all">{d.originalFilename}</span>, {size(d.size)}. Added {formatDateTime(d.createdAt, data.display.dateFormat as never, data.display.timeZone)}{d.createdByFirst
								? ` by ${d.createdByFirst} ${d.createdByLast}`
								: ''}.
						</p>
					</div>
					<div class="flex flex-wrap gap-1">
						{#if isPdf(d)}<Button variant="outline" size="sm" onclick={() => (viewer = { open: true, id: d.id, title: d.title })}><Eye /> View</Button>{/if}
						<Button variant="ghost" size="sm" href="/admin/attachments/{d.id}/file?download=1"><Download /> Download</Button>
						{#if !readOnly}
							{#if d.active}
								<Button
									variant="ghost"
									size="sm"
									onclick={() => {
										editing = { id: d.id, title: d.title, description: d.description ?? '', filename: d.originalFilename, isPdf: isPdf(d) };
										editOpen = true;
									}}>Edit</Button
								>
							{:else}
								<form method="POST" action="?/docRestore" use:enhance={quiet}>
									<input type="hidden" name="id" value={d.id} />
									<Button type="submit" variant="outline" size="sm">Restore</Button>
								</form>
							{/if}
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</section>

<PdfViewer bind:open={viewer.open} url="/admin/attachments/{viewer.id}/file" downloadUrl="/admin/attachments/{viewer.id}/file?download=1" title={viewer.title} />

<Sheet.Root bind:open={editOpen}>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">Edit document details</Sheet.Title>
		{#if editing}
			<p class="truncate text-sm text-muted-foreground">{editing.filename}</p>
			<form method="POST" action="?/docUpdate" use:enhance={withToast({ onSuccess: () => (editOpen = false) })} class="grid gap-4">
				<input type="hidden" name="id" value={editing.id} />
				<div class="grid gap-2">
					<Label for="d-title">Title</Label>
					<Input id="d-title" name="title" bind:value={editing.title} required maxlength={200} />
					<p class="text-xs text-muted-foreground">For example "Signed agreement" or "Condition report on return".</p>
				</div>
				<div class="grid gap-2">
					<Label for="d-desc">Description <span class="font-normal text-muted-foreground">(optional)</span></Label>
					<Textarea id="d-desc" name="description" rows={3} bind:value={editing.description} />
				</div>
				<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
					<Button type="submit" variant="ghost" class="text-destructive" formaction="?/docRetire" formnovalidate>Retire document</Button>
					<div class="flex gap-2">
						{#if editing.isPdf}<Button type="submit" variant="outline" formaction="?/docPreview" formnovalidate>Make preview again</Button>{/if}
						<Button type="submit">Save</Button>
					</div>
				</div>
			</form>
		{/if}
	</Sheet.Content>
</Sheet.Root>
