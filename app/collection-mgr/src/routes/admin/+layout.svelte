<script lang="ts">
	import { ModeWatcher } from 'mode-watcher';
	import { Toaster } from '#lib/components/ui/sonner/index.ts';

	let { data, children } = $props();
</script>

<svelte:head>
	{@html `<style>:root{${data.brand.css}}</style>`}
</svelte:head>

<ModeWatcher defaultMode="system" />
<Toaster richColors position="top-center" />
{@render children()}
