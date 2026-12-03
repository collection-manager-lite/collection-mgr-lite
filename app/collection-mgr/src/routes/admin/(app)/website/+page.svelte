<script lang="ts">
	import { enhance } from '$app/forms';
	import { invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { onDestroy } from 'svelte';

	let { data } = $props();
	const s = $derived(data.status);
	const isAdmin = $derived(page.data.user?.role === 'admin');
	const fmt = (d: Date | string | null) => (d ? formatDateTime(d, data.display.dateFormat, data.display.timeZone) : '');
	const size = (b: number | null) => (b === null ? '' : b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
	let busy = $state(false);

	// While a build runs, check every two seconds.
	let timer: ReturnType<typeof setInterval> | null = null;
	$effect(() => {
		if (s.active && !timer) timer = setInterval(() => invalidateAll(), 2000);
		if (!s.active && timer) (clearInterval(timer), (timer = null));
	});
	onDestroy(() => timer && clearInterval(timer));

	const statusLabel: Record<string, string> = { queued: 'Waiting to start', running: 'Publishing', succeeded: 'Published', failed: 'Failed' };
	const triggerLabel: Record<string, string> = { manual: 'Publish button', auto: 'Auto publish', rollback: 'Rollback' };
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/media', label: 'Media and publishing' }, { label: 'Website' }]} />
<PageHeader title="Website" description="Publish the public website from objects marked Public, preview it, and go back to the earlier version if needed." helpTopic="website-publishing">
	{#snippet actions()}
		<form method="POST" action="?/publish" use:enhance={withToast({ setBusy: (v) => (busy = v) })}>
			<Button type="submit" disabled={busy || !!s.active}>{s.active ? 'Publishing...' : 'Publish website'}</Button>
		</form>
	{/snippet}
</PageHeader>

<IntroBanner id="website">
	Publishing builds a fresh copy of the website from every Public object and image. The old version stays live until the new one is ready, and is kept so you can go back to it.
</IntroBanner>

<div class="grid gap-4 lg:grid-cols-3">
	<section class="grid content-start gap-3 rounded-xl border bg-card p-5 shadow-xs lg:col-span-2">
		<div class="flex flex-wrap items-center gap-2">
			<h2 class="mr-auto text-lg font-semibold">Live website</h2>
			<Badge variant={s.live ? 'success' : 'secondary'}>{s.live ? 'Online' : 'Offline'}</Badge>
		</div>
		{#if !s.websiteOn}
			<Alert>
				<p>
					The Public website switch is off, so nothing is shown to the public. You can still publish and preview.
					{#if isAdmin}<a class="font-medium underline" href="/admin/settings/features">Switch it on in Features</a>{:else}An Admin can switch it on in Settings, Features.{/if}
				</p>
			</Alert>
		{/if}
		{#if s.current}
			<dl class="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1.5 text-sm">
				<dt class="text-muted-foreground">Published</dt>
				<dd>{fmt(s.current.finishedAt)}{s.current.startedBy ? ` by ${s.current.startedBy}` : ''}</dd>
				<dt class="text-muted-foreground">Contains</dt>
				<dd>{s.current.objectCount} objects, {s.current.imageCount} images, {s.current.pageCount} pages ({size(s.current.sizeBytes)})</dd>
				<dt class="text-muted-foreground">Since then</dt>
				<dd>
					{#if s.changes > 0}<Badge variant="warning">Website out of date: {s.changes} {s.changes === 1 ? 'change' : 'changes'} since last publish</Badge>{:else}No changes{/if}
				</dd>
			</dl>
			<div class="flex flex-wrap gap-2 pt-1">
				<Button variant="outline" href="/admin/website/preview/" target="_blank" rel="noopener">Preview</Button>
				{#if s.live}<Button variant="outline" href="/" target="_blank" rel="noopener">Open the website</Button>{/if}
				{#if s.downloadOn && isAdmin}<Button variant="outline" href="/admin/website/download" data-sveltekit-reload>Download built site (zip)</Button>{/if}
			</div>
		{:else}
			<p class="text-sm text-muted-foreground">
				Not published yet. {s.changes} Public {s.changes === 1 ? 'object is' : 'objects are'} ready. Press Publish website to build it; you can preview it before switching the website on.
			</p>
		{/if}
		{#if s.active}
			<Alert><p>{statusLabel[s.active.status]}. This usually takes under a minute for a small collection.</p></Alert>
		{/if}
	</section>

	<section class="grid content-start gap-3 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Earlier version</h2>
		{#if s.previous}
			<p class="text-sm text-muted-foreground">Published {fmt(s.previous.finishedAt)} with {s.previous.objectCount} objects.</p>
			{#if isAdmin}
				<form method="POST" action="?/rollback" use:enhance={withToast({ setBusy: (v) => (busy = v) })}>
					<Button type="submit" variant="outline" disabled={busy || !!s.active}>Go back to this version</Button>
				</form>
				<p class="text-xs text-muted-foreground">Swaps the two versions in one step. You can swap back the same way.</p>
			{:else}
				<p class="text-xs text-muted-foreground">An Admin can go back to this version if the latest publish has a problem.</p>
			{/if}
		{:else}
			<p class="text-sm text-muted-foreground">After the second publish, the version before it is kept here so you can go back in one step.</p>
		{/if}
		<p class="border-t pt-3 text-xs text-muted-foreground">
			Auto publish: {s.autoPublish === 'off' ? 'off' : s.autoPublish === 'nightly' ? 'every night' : 'after changes'}.
			{#if isAdmin}<a class="underline" href="/admin/settings/features">Change</a> · <a class="underline" href="/admin/settings/website">Website words and layout</a>{/if}
		</p>
	</section>
</div>

<section class="mt-4 rounded-xl border bg-card shadow-xs">
	<h2 class="border-b px-5 py-3 text-lg font-semibold">Publishing history</h2>
	{#if s.recent.length === 0}
		<p class="px-5 py-6 text-sm text-muted-foreground">Nothing published yet.</p>
	{:else}
		<ul class="divide-y">
			{#each s.recent as r (r.id)}
				<li class="grid gap-1 px-5 py-3 text-sm">
					<div class="flex flex-wrap items-center gap-2">
						<Badge variant={r.status === 'succeeded' ? 'success' : r.status === 'failed' ? 'destructive' : 'secondary'}>{statusLabel[r.status]}</Badge>
						{#if r.id === s.current?.id}<Badge variant="outline">Current</Badge>{:else if r.id === s.previous?.id}<Badge variant="outline">Earlier version</Badge>{/if}
						<span>{fmt(r.queuedAt)}</span>
						<span class="text-muted-foreground">{triggerLabel[r.trigger] ?? r.trigger}{r.startedBy ? `, ${r.startedBy}` : ''}</span>
						{#if r.status === 'succeeded'}<span class="text-muted-foreground">{r.objectCount} objects, {r.pageCount} pages</span>{/if}
					</div>
					{#if r.error}<p class="text-destructive">{r.error}</p>{/if}
				</li>
			{/each}
		</ul>
	{/if}
</section>
