<script lang="ts">
	import type { Snippet } from 'svelte';
	import { page } from '$app/state';
	import * as Collapsible from '#lib/components/ui/collapsible/index.ts';
	import { cardStartsOpen, rememberCard } from '#lib/collapsed-cards.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';

	/**
	 * A detail card whose body the person can fold away by pressing its title.
	 * Open by default; the choice is remembered per card (see collapsed-cards.ts).
	 * Folded cards still print in full.
	 */
	let { id, title, children }: { id: string; title: string; children: Snippet } = $props();

	// svelte-ignore state_referenced_locally
	let open = $state(cardStartsOpen(id, page.data.collapsedCards));

	function changed(v: boolean) {
		const userId = page.data.user?.id;
		if (userId) rememberCard(userId, id, v, page.data.collapsedCards);
	}
</script>

<Collapsible.Root bind:open onOpenChange={changed}>
	{#snippet child({ props })}
		<section {...props} class="group rounded-xl border bg-card shadow-xs">
			<h2 class="font-semibold">
				<Collapsible.Trigger
					class="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-5 py-3 text-left outline-none hover:bg-muted/50 focus-visible:ring-[3px] focus-visible:ring-ring/50 print:pointer-events-none"
				>
					<span>{title}</span>
					<ChevronDown aria-hidden="true" class="size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=closed]:-rotate-90 print:hidden" />
				</Collapsible.Trigger>
			</h2>
			<Collapsible.Content forceMount class="px-5 pb-5 data-[state=closed]:hidden print:!block">
				{@render children()}
			</Collapsible.Content>
		</section>
	{/snippet}
</Collapsible.Root>
