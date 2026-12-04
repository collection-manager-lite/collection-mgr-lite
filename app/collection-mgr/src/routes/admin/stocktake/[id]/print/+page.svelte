<script lang="ts">
	import { page as appPage } from '$app/state';
	import { HelpButton } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { formatDateTime, type DateFormat } from '#lib/format.ts';
	import { RESULT_LABELS, STOCKTAKE_STATUS_LABELS, type ItemResult } from '#lib/stocktake.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Printer from '@lucide/svelte/icons/printer';

	let { data } = $props();
	const s = $derived(data.stocktake);
	const t = $derived(data.totals);
	const when = (v: Date | string | null) => (v ? formatDateTime(v, data.dateFormat as DateFormat, data.timeZone) : '');
	const finished = $derived(s.status === 'finished');
	const groups = $derived(
		(['misplaced', finished ? 'missing' : 'pending', 'found'] as ItemResult[]).map((r) => ({ result: r, rows: data.items.filter((i) => i.result === r || (r === 'pending' && i.result === 'missing')) }))
	);
	const reviewText = (r: string | null) => (r === 'moved' ? 'Moved to where found' : r === 'left' ? 'Left as recorded' : 'To review');

	function print() {
		fetch('?/printed', { method: 'POST', body: new FormData(), headers: { 'x-sveltekit-action': 'true' } }).catch(() => {});
		window.print();
	}
</script>

<svelte:head>
	<title>Stocktake report {s.stocktakeNumber} · {appPage.data.brand?.appName || 'Collection Mgr - Lite'}</title>
	{@html `<style>@page{size:A4;margin:14mm 12mm}</style>`}
</svelte:head>

<div class="min-h-screen bg-muted/40 print:min-h-0 print:bg-white">
	<header class="sticky top-0 z-10 border-b bg-card print:hidden">
		<div class="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-3 sm:px-8">
			<Button variant="ghost" size="sm" href="/admin/stocktake/{s.id}"><ArrowLeft /> Back</Button>
			<div class="min-w-0 flex-1">
				<h1 class="text-xl font-semibold tracking-tight">Print stocktake report</h1>
				<p class="text-sm text-muted-foreground">Print it on paper or choose Save as PDF in the print window.</p>
			</div>
			<HelpButton helpTopic="stocktake-report" />
			<Button onclick={print}><Printer /> Print</Button>
		</div>
	</header>

	<main class="mx-auto my-6 max-w-5xl bg-white px-8 py-10 text-[12px] leading-relaxed text-black shadow-md sm:px-10 print:m-0 print:max-w-none print:p-0 print:shadow-none">
		<div class="flex items-start justify-between gap-6 border-b border-black/20 pb-4">
			<div>
				<p class="text-xs tracking-wide text-black/60 uppercase">{data.org.name}</p>
				<h2 class="mt-1 text-2xl font-semibold">Stocktake report</h2>
				<p class="mt-1"><span class="font-mono font-semibold">{s.stocktakeNumber}</span>{s.name ? `: ${s.name}` : ''} · {STOCKTAKE_STATUS_LABELS[s.status]}</p>
			</div>
			{#if data.org.hasLogo}<img src="/admin/branding/logo/light?v={appPage.data.brand?.version ?? ''}" alt="{data.org.name} logo" class="max-h-16 max-w-40 object-contain" />{/if}
		</div>

		<dl class="mt-4 grid grid-cols-[9rem_1fr] gap-x-4 gap-y-1">
			<dt class="text-black/60">Location</dt>
			<dd>{data.locationPath}{s.includeSublocations ? ' and its sub-locations' : ' only'}</dd>
			<dt class="text-black/60">Started</dt>
			<dd>{when(s.startedAt)}{data.startedByName ? ` by ${data.startedByName}` : ''}</dd>
			{#if s.finishedAt}<dt class="text-black/60">Finished</dt><dd>{when(s.finishedAt)}{data.finishedByName ? ` by ${data.finishedByName}` : ''}</dd>{/if}
			{#if data.people.length}<dt class="text-black/60">Recorded by</dt><dd>{data.people.map((p) => p.name).join(', ')}</dd>{/if}
			{#if s.notes}<dt class="text-black/60">Notes</dt><dd class="whitespace-pre-line">{s.notes}</dd>{/if}
		</dl>

		<div class="mt-5 grid grid-cols-5 gap-2 text-center">
			{#each [{ l: 'On the list', v: t.expected }, { l: 'Found', v: t.found }, { l: finished ? 'Missing' : 'Not found yet', v: t.pending }, { l: 'Misplaced', v: t.misplaced }, { l: 'Unknown codes', v: t.unknown }] as c (c.l)}
				<div class="rounded border border-black/20 p-2">
					<p class="text-xl font-semibold tabular-nums">{c.v}</p>
					<p class="text-[11px] text-black/60">{c.l}</p>
				</div>
			{/each}
		</div>

		{#each groups as g (g.result)}
			{#if g.rows.length}
				<section class="mt-6 break-inside-auto">
					<h3 class="mb-1 text-sm font-semibold">{RESULT_LABELS[g.result]} ({g.rows.length})</h3>
					<table class="w-full border-collapse text-left">
						<thead>
							<tr class="border-b border-black/30 text-[11px] text-black/60">
								<th class="py-1 pr-2 font-medium">Number</th>
								<th class="py-1 pr-2 font-medium">Title</th>
								<th class="py-1 pr-2 font-medium">Recorded location</th>
								{#if g.result !== 'pending' && g.result !== 'missing'}<th class="py-1 pr-2 font-medium">Found in</th><th class="py-1 pr-2 font-medium">Found by</th>{/if}
								{#if g.result === 'misplaced'}<th class="py-1 pr-2 font-medium">Review</th>{/if}
								{#if g.result === 'found'}<th class="py-1 font-medium">Condition and note</th>{/if}
							</tr>
						</thead>
						<tbody>
							{#each g.rows as r (r.objectId)}
								<tr class="break-inside-avoid border-b border-black/10 align-top">
									<td class="py-1 pr-2 font-mono whitespace-nowrap">{r.accessionNumber ?? r.objectNumber}{#if r.accessionNumber}<span class="block text-[10px] text-black/60">{r.objectNumber}</span>{/if}</td>
									<td class="py-1 pr-2">{r.title}{!r.expected ? ' (not on list)' : ''}</td>
									<td class="py-1 pr-2">{r.currentLocation ?? ''}</td>
									{#if g.result !== 'pending' && g.result !== 'missing'}<td class="py-1 pr-2">{r.foundLocation ?? ''}</td><td class="py-1 pr-2 whitespace-nowrap">{r.foundByName ?? ''}</td>{/if}
									{#if g.result === 'misplaced'}<td class="py-1 pr-2">{reviewText(r.review)}</td>{/if}
									{#if g.result === 'found'}<td class="py-1">{[r.conditionLabel, r.note].filter(Boolean).join(': ')}</td>{/if}
								</tr>
							{/each}
						</tbody>
					</table>
				</section>
			{/if}
		{/each}

		{#if data.unknown.length}
			<section class="mt-6">
				<h3 class="mb-1 text-sm font-semibold">Unknown codes ({data.unknown.length})</h3>
				<table class="w-full border-collapse text-left">
					<tbody>
						{#each data.unknown as u (u.code)}
							<tr class="border-b border-black/10"><td class="py-1 pr-2 font-mono">{u.code}</td><td class="py-1">scanned {u.times} time{u.times === 1 ? '' : 's'}, last {when(u.last_at)}{u.last_by ? ` by ${u.last_by}` : ''}</td></tr>
						{/each}
					</tbody>
				</table>
			</section>
		{/if}

		{#if data.late.length}
			<section class="mt-6">
				<h3 class="mb-1 text-sm font-semibold">Arrived late, not counted ({data.late.length})</h3>
				<table class="w-full border-collapse text-left">
					<tbody>
						{#each data.late as l (l.id)}
							<tr class="border-b border-black/10">
								<td class="py-1 pr-2 font-mono">{l.objectNumber ?? l.code}</td>
								<td class="py-1 pr-2">{l.title ?? ''}</td>
								<td class="py-1">{l.action === 'not_found' ? 'Tick taken off' : 'Found'}{l.locationName ? ` in ${l.locationName}` : ''}, {when(l.happenedAt)}{l.name ? ` by ${l.name}` : ''}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			</section>
		{/if}

		<p class="mt-8 border-t border-black/20 pt-2 text-[10px] text-black/50">Printed {when(new Date())} from {appPage.data.brand?.appName || 'Collection Mgr - Lite'}.</p>
	</main>
</div>
