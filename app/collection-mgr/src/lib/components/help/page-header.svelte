<script lang="ts">
	import { page } from '$app/state';
	import type { Snippet } from 'svelte';
	import HelpButton from './help-button.svelte';

	let {
		title,
		description,
		helpTopic,
		actions,
		tabTitle
	}: { title: string; description?: string; helpTopic: string; actions?: Snippet; tabTitle?: string } = $props();
	// Browser tab: the page name, then the app name from Branding. tabTitle replaces the page name (empty for the app name alone).
	const appName = $derived(page.data.brand?.appName || 'Collection Mgr - Lite');
	const tab = $derived((tabTitle ?? title) ? `${tabTitle ?? title} · ${appName}` : appName);
</script>

<svelte:head><title>{tab}</title></svelte:head>

<!-- The text asks for at least 20rem, so on narrow screens the buttons wrap below it and the description uses the full width. -->
<div class="mb-6 flex flex-wrap items-start gap-3">
	<div class="min-w-0 flex-[1_1_20rem]">
		<h1 class="text-2xl font-semibold tracking-tight">{title}</h1>
		{#if description}<p class="mt-1 text-sm text-muted-foreground">{description}</p>{/if}
	</div>
	<div class="flex flex-wrap items-center gap-2">
		{@render actions?.()}
		<HelpButton {helpTopic} />
	</div>
</div>
