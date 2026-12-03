<script lang="ts">
	import { page } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.ts';
</script>

<svelte:head><title>{page.status === 404 ? 'Page not found' : 'Something went wrong'} · {page.data.brand?.appName || 'Collection Mgr - Lite'}</title></svelte:head>

<main class="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
	<p class="text-sm font-medium text-muted-foreground">Error {page.status}</p>
	<h1 class="text-2xl font-semibold">{page.status === 404 ? 'We could not find that page' : page.error?.message}</h1>
	{#if page.error?.errorId}<p class="text-xs text-muted-foreground">Reference: {page.error.errorId}</p>{/if}
	<Button href="/admin" class="mt-2">Go to the dashboard</Button>
</main>
