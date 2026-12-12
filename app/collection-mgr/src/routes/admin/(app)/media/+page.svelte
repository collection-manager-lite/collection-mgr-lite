<script lang="ts">
	import { goto, invalidateAll } from '$app/navigation';
	import { page } from '$app/state';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import EmptyState from '#lib/components/records/empty-state.svelte';
	import Pager from '#lib/components/records/pager.svelte';
	import VisibilityBadge from '#lib/components/records/visibility-badge.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { cn } from '#lib/utils.ts';
	import Music from '@lucide/svelte/icons/music';
	import Video from '@lucide/svelte/icons/video';

	let { data } = $props();
	let q = $state(page.url.searchParams.get('q') ?? '');
	const isAdmin = $derived(page.data.user?.role === 'admin');
	function setParam(key: string, value: string | null) {
		const u = new URL(page.url.href);
		if (value) u.searchParams.set(key, value);
		else u.searchParams.delete(key);
		u.searchParams.delete('page');
		goto(u.pathname + u.search, { reset: false });
	}
	// While image sizes are being made, refresh the counts every 10 seconds so the progress bar moves.
	$effect(() => {
		if (!data.counts.pending) return;
		const t = setInterval(() => invalidateAll(), 10_000);
		return () => clearInterval(t);
	});
	const sizesTotal = $derived(data.counts.pending + data.counts.ready + data.counts.failed);
	const sizesDone = $derived(data.counts.ready + data.counts.failed);
	const rightsCode = (id: number | null) => data.rights.find((r) => r.id === id)?.licenceCode ?? data.rights.find((r) => r.id === id)?.label;
	const chips = $derived([
		{ key: 'no-rights', label: 'No rights statement', n: data.counts.noRights },
		{ key: 'no-alt', label: 'Missing alt text', n: data.counts.noAlt },
		...(data.counts.failed ? [{ key: 'failed', label: 'Image sizes failed', n: data.counts.failed }] : [])
	]);
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { label: 'Stage 5' }]} />
<PageHeader title="Media and publishing" description="Images, audio and video for every object, their rights, and what the public can see." helpTopic="stage-media">
	{#snippet actions()}
		<Button href="/admin/website">Publish website</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="media">
	Add media from an object's record, on its Media tab. This page shows everything in one place so you can fix missing rights and alt text.
</IntroBanner>

{#if data.counts.pending > 0}
	<section class="mb-4 rounded-xl border bg-card p-4 text-sm shadow-xs" aria-live="polite">
		<div class="mb-2 flex flex-wrap items-center justify-between gap-2">
			<span class="font-medium">Making image sizes: {sizesDone.toLocaleString()} of {sizesTotal.toLocaleString()} done</span>
			<span class="text-muted-foreground">{data.counts.pending.toLocaleString()} waiting. This page updates by itself.</span>
		</div>
		<div class="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Image sizes made" aria-valuemin={0} aria-valuemax={sizesTotal} aria-valuenow={sizesDone}>
			<div class="h-full rounded-full bg-primary transition-all" style="width: {sizesTotal ? (100 * sizesDone) / sizesTotal : 0}%"></div>
		</div>
	</section>
{/if}

<section class="mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-card p-4 text-sm shadow-xs">
	<span class="flex items-center gap-2 font-medium">Public website <Badge variant={data.features.publicWebsite ? 'success' : 'secondary'}>{data.features.publicWebsite ? 'On' : 'Off'}</Badge></span>
	<span class="flex items-center gap-2 font-medium">Open API <Badge variant={data.features.openApi ? 'success' : 'secondary'}>{data.features.openApi ? 'On' : 'Off'}</Badge></span>
	<span class="min-w-60 flex-1 text-muted-foreground">
		{data.counts.publicObjects} objects are marked Public.
		{#if data.site.changes > 0}<Badge variant="warning">Website out of date: {data.site.changes} {data.site.changes === 1 ? 'change' : 'changes'} since last publish</Badge>{:else if data.site.published}The website is up to date.{/if}
	</span>
	<a href="/admin/website" class="font-medium hover:underline">Website and publishing</a>
	{#if isAdmin}<a href="/admin/settings/website" class="font-medium hover:underline">Website settings</a><a href="/admin/settings/api" class="font-medium hover:underline">Open API settings</a>{/if}
</section>

<div class="mb-4 flex flex-wrap gap-2">
	<form class="min-w-56 flex-[2]" onsubmit={(e) => (e.preventDefault(), setParam('q', q))}>
		<Input type="search" bind:value={q} placeholder="Search by object, caption or file name" aria-label="Search media" />
	</form>
	<NativeSelect class="flex-1" value={data.kind ?? ''} onchange={(e) => setParam('kind', e.currentTarget.value)} aria-label="Kind of media">
		<option value="">All media</option>
		<option value="image">Images</option>
		<option value="audio">Audio</option>
		<option value="video">Video</option>
	</NativeSelect>
	<NativeSelect class="flex-1" value={data.rightsFilter} onchange={(e) => setParam('rights', e.currentTarget.value)} aria-label="Rights statement">
		<option value="">Any rights statement</option>
		<option value="none">No rights statement</option>
		{#each data.rights as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
	</NativeSelect>
</div>
<div class="mb-4 flex flex-wrap items-center gap-2 text-sm">
	<span class="text-muted-foreground">Needs attention:</span>
	<a href="/admin/objects?visibility=public&attention=no-image" class="rounded-full border px-3 py-1 hover:bg-muted">Public objects with no image ({data.counts.publicNoImage})</a>
	{#each chips as chip (chip.key)}
		<button
			class={cn('rounded-full border px-3 py-1', data.attention === chip.key ? 'border-warning/40 bg-warning-bg text-warning' : 'hover:bg-muted')}
			aria-pressed={data.attention === chip.key}
			onclick={() => setParam('attention', data.attention === chip.key ? null : chip.key)}>{chip.label} ({chip.n})</button
		>
	{/each}
</div>

{#if data.list.rows.length === 0}
	<div class="rounded-xl border bg-card shadow-xs">
		<EmptyState title={data.counts.total ? 'Nothing matches' : 'No media yet'}>
			{#snippet children()}{data.counts.total ? 'Try another search or clear the filters.' : 'Open an object and upload photos on its Media tab. They will all show here.'}{/snippet}
			{#snippet actions()}<Button variant="outline" href="/admin/objects">Find an object</Button>{/snippet}
		</EmptyState>
	</div>
{:else}
	<ul class="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
		{#each data.list.rows as m (m.id)}
			<li class="overflow-hidden rounded-xl border bg-card shadow-xs">
				<a href="/admin/objects/{m.objectNumber}?tab=media" class="block">
					<div class="flex aspect-[4/3] items-center justify-center bg-muted text-muted-foreground">
						{#if m.kind === 'image'}
							<img src="/admin/media/file/{m.id}/thumb" alt={m.altText ?? ''} loading="lazy" class="size-full object-cover" />
						{:else if m.kind === 'video' && m.derivativeStatus === 'ready'}
							<span class="relative size-full"><img src="/admin/media/file/{m.id}/thumb" alt="" loading="lazy" class="size-full object-cover" /><Video class="absolute right-2 bottom-2 size-5 rounded bg-black/60 p-0.5 text-white" /></span>
						{:else if m.kind === 'video'}<Video class="size-8" />{:else}<Music class="size-8" />{/if}
					</div>
					<div class="grid gap-1 p-3 text-sm">
						<p class="truncate font-medium">{m.title}</p>
						<p class="truncate font-mono text-xs text-muted-foreground">{m.accessionNumber ?? m.objectNumber}</p>
						<div class="flex flex-wrap gap-1">
							<VisibilityBadge value={m.visibility} />
							{#if rightsCode(m.rightsId)}<Badge variant="outline">{rightsCode(m.rightsId)}</Badge>{:else}<Badge variant="warning">No rights</Badge>{/if}
						</div>
					</div>
				</a>
			</li>
		{/each}
	</ul>
	<Pager page={data.list.page} pages={data.list.pages} total={data.list.total} pageSize={data.list.pageSize} noun="files" />
{/if}
