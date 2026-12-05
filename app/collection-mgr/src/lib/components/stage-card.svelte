<script lang="ts">
	import { HelpButton } from '#lib/components/help/index.ts';
	import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { page } from '$app/state';
	import { cardStartsOpen, rememberCard } from '#lib/collapsed-cards.ts';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';

	export interface StageRow {
		label: string;
		value: string | number;
		attention?: boolean;
	}

	let {
		stage,
		kicker,
		cardKey,
		title,
		count,
		countLabel,
		rows,
		link,
		helpTopic,
		note
	}: {
		/** Stage number, shown above the title. Cards that are not a stage give a kicker and a cardKey instead. */
		stage?: number;
		kicker?: string;
		cardKey?: string;
		title: string;
		count: string | number;
		countLabel: string;
		rows: StageRow[];
		link?: { href: string; label: string } | null;
		helpTopic: string;
		note?: string;
	} = $props();

	// Folding a card hides only its rows; the title, headline count and link stay.
	// The choice is remembered per card for this person in this browser.
	// svelte-ignore state_referenced_locally
	const cardId = cardKey ? `dashboard.${cardKey}` : `dashboard.stage-${stage}`;
	// svelte-ignore state_referenced_locally
	const headingId = cardKey ? `card-${cardKey}` : `stage-${stage}`;
	// svelte-ignore state_referenced_locally
	let open = $state(cardStartsOpen(cardId, page.data.collapsedCards));
	function changed(v: boolean) {
		const userId = page.data.user?.id;
		if (userId) rememberCard(userId, cardId, v, page.data.collapsedCards);
	}
</script>

<Collapsible.Root bind:open onOpenChange={changed}>
	{#snippet child({ props })}
		<section {...props} class="group flex flex-col rounded-xl border bg-card p-5 shadow-xs data-[state=closed]:self-start" aria-labelledby={headingId}>
			<div class="flex items-start justify-between gap-3">
				<div>
					<p class="text-xs text-muted-foreground">{kicker ?? `Stage ${stage}`}</p>
					<h2 id={headingId} class="font-semibold">{title}</h2>
				</div>
				<div class="flex items-center gap-1">
					<HelpButton {helpTopic} />
					<Collapsible.Trigger>
						{#snippet child({ props: trigger })}
							<Button {...trigger} variant="ghost" size="icon" class="size-9 rounded-full text-muted-foreground" aria-label="{open ? 'Hide' : 'Show'} the details for {title}">
								<ChevronDown aria-hidden="true" class="size-4 transition-transform group-data-[state=closed]:-rotate-90" />
							</Button>
						{/snippet}
					</Collapsible.Trigger>
				</div>
			</div>
			<p class="mt-3 flex items-baseline gap-2">
				<span class="text-3xl font-bold tabular-nums">{count}</span>
				<span class="text-sm text-muted-foreground">{countLabel}</span>
			</p>
			<Collapsible.Content forceMount class="data-[state=closed]:hidden">
				<dl class="mt-4 divide-y border-y text-sm">
					{#each rows as row (row.label)}
						<div class="flex items-center justify-between gap-3 py-2.5">
							<dt>{row.label}</dt>
							<dd class="font-semibold tabular-nums {row.attention ? 'text-warning' : ''}">{row.value}</dd>
						</div>
					{/each}
				</dl>
			</Collapsible.Content>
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
	{/snippet}
</Collapsible.Root>
