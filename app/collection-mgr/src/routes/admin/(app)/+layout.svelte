<script lang="ts">
	import AppHeader from '#lib/components/layout/app-header.svelte';
	import SideNav from '#lib/components/layout/side-nav.svelte';
	import { navItemOn, staffBottomNav } from '#lib/components/layout/nav.ts';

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
	// Only the switched on features (Settings, Roster and Settings, Messages), plus Profile.
	const bottomNav = $derived(staffBottomNav.filter((i) => navItemOn(i.href, data.rosterOn, data.messagesOn)));
</script>

<a href="#main" class="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:bg-card focus:p-2"
	>Skip to content</a
>
{#if data.demo}
	<div role="note" class="bg-amber-100 px-4 py-1.5 text-center text-sm text-amber-950 dark:bg-amber-900 dark:text-amber-50">
		This is a demo. Everyone shares this account, nothing is emailed, and all changes are wiped every night.
		<a href="/admin/help/demo" class="font-medium underline">About the demo</a>
	</div>
{/if}
<AppHeader brand={data.brand} user={data.user} unread={data.unreadMessages} rosterOn={data.rosterOn} messagesOn={data.messagesOn} />
<div class="flex min-h-[calc(100vh-4rem)]">
	<aside class="sticky top-16 hidden h-[calc(100vh-4rem)] w-56 shrink-0 overflow-y-auto border-r bg-sidebar lg:block">
		<SideNav isAdmin={data.user.role === 'admin'} isStaff={data.user.role === 'staff'} unread={data.unreadMessages} rosterOn={data.rosterOn} messagesOn={data.messagesOn} />
	</aside>
	<main id="main" class={['min-w-0 flex-1 px-4 py-6 sm:px-8 sm:py-8', data.user.role === 'staff' && bottomNav.length > 1 && 'max-sm:pb-24']}>
		<div class="mx-auto max-w-6xl">
			{@render children()}
		</div>
	</main>
</div>
{#if data.user.role === 'staff' && bottomNav.length > 1}
	<!-- Staff on a phone: Roster, Messages and Profile along the bottom (from Rosty). -->
	<nav aria-label="Staff" style="grid-template-columns: repeat({bottomNav.length}, minmax(0, 1fr))" class="fixed inset-x-0 bottom-0 z-40 grid border-t bg-card pb-[env(safe-area-inset-bottom)] sm:hidden">
		{#each bottomNav as item (item.href)}
			{@const on = page.url.pathname === item.href || page.url.pathname.startsWith(item.href + '/')}
			<a href={item.href} aria-current={on ? 'page' : undefined} class={['relative flex h-16 flex-col items-center justify-center gap-1 text-xs', on ? 'font-semibold text-primary' : 'text-muted-foreground']}>
				<item.icon class="size-5" />
				{item.label}
				{#if 'badge' in item && data.unreadMessages > 0}
					<span class="absolute top-2 left-[calc(50%+6px)] rounded-full bg-primary px-1.5 text-[10px] font-semibold text-primary-foreground">{data.unreadMessages}</span>
				{/if}
			</a>
		{/each}
	</nav>
{/if}
