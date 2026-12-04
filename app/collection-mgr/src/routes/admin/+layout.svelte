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
	<!-- Lets staff install the app on a phone or computer (help topic installing-the-app). -->
	<link rel="manifest" href="/admin/branding/manifest.webmanifest?v={data.brand.iconVersion}" />
	<link rel="apple-touch-icon" href="/admin/branding/icon/apple-touch.png?v={data.brand.iconVersion}" />
	<meta name="theme-color" content={data.brand.headerColour} />
	<meta name="mobile-web-app-capable" content="yes" />
	<meta name="apple-mobile-web-app-title" content={data.brand.orgName} />
</svelte:head>

<ModeWatcher defaultMode="system" />
<Toaster richColors position="top-center" />
{@render children()}
