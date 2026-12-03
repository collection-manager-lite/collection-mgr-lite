<script lang="ts">
	import { getHelp, renderHelp } from '#lib/help.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { cn } from '#lib/utils.ts';

	let { helpTopic, label = 'Help', class: className }: { helpTopic: string; label?: string; class?: string } = $props();

	const topic = $derived(getHelp(helpTopic));
	let open = $state(false);
</script>

{#if topic}
	<Sheet.Root bind:open>
		<Sheet.Trigger
			class={cn(
				'inline-flex size-9 shrink-0 items-center justify-center rounded-full border bg-card text-sm font-semibold text-muted-foreground transition hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none',
				className
			)}
			aria-label="{label}: {topic.title}"
			title="{label}: {topic.title}"
		>
			?
		</Sheet.Trigger>
		<Sheet.Content class="overflow-y-auto p-6">
			<div class="pr-8">
				<p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Help</p>
				<Sheet.Title class="mt-1 text-xl font-semibold">{topic.title}</Sheet.Title>
				{#if topic.spectrum}
					<p class="mt-1 text-xs text-muted-foreground">Spectrum procedure: {topic.spectrum}</p>
				{/if}
			</div>
			<div class="prose-help">
				{@html renderHelp(topic)}
			</div>
			<a href="/admin/help" class="mt-auto text-sm text-primary underline-offset-4 hover:underline" onclick={() => (open = false)}
				>Browse all help topics</a
			>
		</Sheet.Content>
	</Sheet.Root>
{/if}
