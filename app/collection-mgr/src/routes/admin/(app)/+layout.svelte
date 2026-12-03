<script lang="ts">
	import AppHeader from '#lib/components/layout/app-header.svelte';
	import SideNav from '#lib/components/layout/side-nav.svelte';

	import { afterNavigate, replaceState } from '$app/navigation';
	import { page } from '$app/state';
	import { toast } from 'svelte-sonner';

	let { data, children } = $props();

	// Pages that redirect after saving pass a short message as ?saved=...
	afterNavigate(() => {
		const msg = page.url.searchParams.get('saved');
		if (!msg) return;
		toast.success(msg);
		const u = new URL(page.url.href);
		u.searchParams.delete('saved');
		replaceState(u.pathname + u.search, page.state);
	});
</script>

<a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-card focus:p-2"
	>Skip to content</a
>
<AppHeader brand={data.brand} user={data.user} />
<div class="flex min-h-[calc(100vh-4rem)]">
	<aside class="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
		<SideNav isAdmin={data.user.role === 'admin'} />
	</aside>
	<main id="main" class="min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8">
		<div class="mx-auto max-w-6xl">
			{@render children()}
		</div>
	</main>
</div>
