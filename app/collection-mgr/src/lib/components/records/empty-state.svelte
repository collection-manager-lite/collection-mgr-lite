<script lang="ts">
	import type { Snippet } from 'svelte';

	let { title, children, actions }: { title: string; children?: Snippet; actions?: Snippet } = $props();
</script>

<div class="flex flex-col items-center gap-2 px-6 py-10 text-center">
	<p class="font-medium">{title}</p>
	{#if children}<p class="max-w-md text-sm text-muted-foreground">{@render children()}</p>{/if}
	{#if actions}<div class="mt-2 flex flex-wrap justify-center gap-2">{@render actions()}</div>{/if}
</div>
