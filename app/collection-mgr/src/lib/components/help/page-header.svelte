<script lang="ts">
	import type { Snippet } from 'svelte';
	import HelpButton from './help-button.svelte';

	let {
		title,
		description,
		helpTopic,
		actions
	}: { title: string; description?: string; helpTopic: string; actions?: Snippet } = $props();
</script>

<svelte:head><title>{title}</title></svelte:head>

<div class="mb-6 flex flex-wrap items-start gap-3">
	<div class="min-w-0 flex-1">
		<h1 class="text-2xl font-semibold tracking-tight">{title}</h1>
		{#if description}<p class="mt-1 text-sm text-muted-foreground">{description}</p>{/if}
	</div>
	<div class="flex items-center gap-2">
		{@render actions?.()}
		<HelpButton {helpTopic} />
	</div>
</div>
