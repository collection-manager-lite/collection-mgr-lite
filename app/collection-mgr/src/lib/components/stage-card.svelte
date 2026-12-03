<script lang="ts">
	import { HelpButton } from '#lib/components/help/index.ts';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';

	export interface StageRow {
		label: string;
		value: string | number;
		attention?: boolean;
	}

	let {
		stage,
		title,
		count,
		countLabel,
		rows,
		link,
		helpTopic,
		note
	}: {
		stage: number;
		title: string;
		count: string | number;
		countLabel: string;
		rows: StageRow[];
		link?: { href: string; label: string } | null;
		helpTopic: string;
		note?: string;
	} = $props();
</script>

<section class="flex flex-col rounded-xl border bg-card p-5 shadow-xs" aria-labelledby="stage-{stage}">
	<div class="flex items-start justify-between gap-3">
		<div>
			<p class="text-xs text-muted-foreground">Stage {stage}</p>
			<h2 id="stage-{stage}" class="font-semibold">{title}</h2>
		</div>
		<HelpButton {helpTopic} />
	</div>
	<p class="mt-3 flex items-baseline gap-2">
		<span class="text-3xl font-bold tabular-nums">{count}</span>
		<span class="text-sm text-muted-foreground">{countLabel}</span>
	</p>
	<dl class="mt-4 divide-y border-y text-sm">
		{#each rows as row (row.label)}
			<div class="flex items-center justify-between gap-3 py-2.5">
				<dt>{row.label}</dt>
				<dd class="font-semibold tabular-nums {row.attention ? 'text-warning' : ''}">{row.value}</dd>
			</div>
		{/each}
	</dl>
	<div class="mt-auto pt-4 text-sm">
		{#if link}
			<a href={link.href} class="inline-flex items-center gap-1 font-medium text-primary hover:underline">
				{link.label}
				<ArrowRight class="size-4" />
			</a>
		{:else if note}
			<span class="text-muted-foreground">{note}</span>
		{/if}
	</div>
</section>
