<script lang="ts">
	import { page as appPage } from '$app/state';
	import { Button } from '#lib/components/ui/button/index.ts';

	let { page, pages, total, pageSize, noun = 'objects' }: { page: number; pages: number; total: number; pageSize: number; noun?: string } = $props();

	function href(n: number) {
		const u = new URL(appPage.url.href);
		if (n <= 1) u.searchParams.delete('page');
		else u.searchParams.set('page', String(n));
		return u.pathname + u.search;
	}
	const from = $derived(total === 0 ? 0 : (page - 1) * pageSize + 1);
	const to = $derived(Math.min(total, page * pageSize));
</script>

<div class="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm text-muted-foreground">
	<span>Showing {from} to {to} of {total} {noun}</span>
	{#if pages > 1}
		<div class="flex gap-2">
			<Button variant="outline" size="sm" href={page > 1 ? href(page - 1) : undefined} disabled={page <= 1}>Previous</Button>
			<Button variant="outline" size="sm" href={page < pages ? href(page + 1) : undefined} disabled={page >= pages}>Next</Button>
		</div>
	{/if}
</div>
