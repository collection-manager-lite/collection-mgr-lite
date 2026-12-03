<script lang="ts">
	import { ModeWatcher } from 'mode-watcher';
	import { Toaster } from '#lib/components/ui/sonner/index.ts';
	import { beforeNavigate } from '$app/navigation';
	import { updated } from '$app/state';

	let { data, children } = $props();

	// After an update, the next click loads the new version in full.
	beforeNavigate(({ willUnload, to }) => {
		if (updated.current && !willUnload && to?.url) location.href = to.url.href;
	});
</script>

<svelte:head>
	{@html `<style>:root{${data.brand.css}}</style>`}
</svelte:head>

<ModeWatcher defaultMode="system" />
<Toaster richColors position="top-center" />
{@render children()}
