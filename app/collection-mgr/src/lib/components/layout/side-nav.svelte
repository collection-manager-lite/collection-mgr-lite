<script lang="ts">
	import { page } from '$app/state';
	import { cn } from '#lib/utils.ts';
	import { adminNav, mainNav, navItemOn, staffNav } from './nav';

	let {
		isAdmin,
		isStaff = false,
		unread = 0,
		rosterOn = false,
		messagesOn = false,
		onnavigate
	}: { isAdmin: boolean; isStaff?: boolean; unread?: number; rosterOn?: boolean; messagesOn?: boolean; onnavigate?: () => void } = $props();
	// Roster and Messages show only while switched on in Settings, Roster and Settings, Messages.
	const items = $derived((isStaff ? staffNav : mainNav).filter((i) => navItemOn(i.href, rosterOn, messagesOn)));

	type Item = { href: string; exact?: boolean; notPrefix?: string; alsoFor?: string[] };
	function active(item: Item) {
		const p = page.url.pathname;
		const under = (href: string) => p === href || p.startsWith(href + '/');
		if (item.alsoFor?.some(under)) return true;
		if (item.exact) return p === item.href;
		if (item.notPrefix && p.startsWith(item.notPrefix)) return false;
		return under(item.href);
	}
	const linkClass = (on: boolean) =>
		cn(
			'flex h-11 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
			on ? 'bg-accent text-accent-foreground' : 'text-foreground/80 hover:bg-muted hover:text-foreground'
		);
</script>

<nav aria-label="Main" class="flex flex-col gap-1 p-3">
	{#each items as item (item.href)}
		<a href={item.href} class={linkClass(active(item))} aria-current={active(item) ? 'page' : undefined} onclick={onnavigate}>
			<item.icon class="size-[18px]" />
			{item.label}
			{#if 'badge' in item && item.badge === 'messages' && unread > 0}
				<span class="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground" aria-label="{unread} unread">{unread}</span>
			{/if}
		</a>
	{/each}
	{#if isAdmin}
		<p class="mt-5 mb-1 px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">Administration</p>
		{#each adminNav as item (item.href)}
			<a href={item.href} class={linkClass(active(item))} aria-current={active(item) ? 'page' : undefined} onclick={onnavigate}>
				<item.icon class="size-[18px]" />
				{item.label}
			</a>
		{/each}
	{/if}
	<!-- The AGPL asks a network service to offer its source; this keeps the link one click away. -->
	<p class="mt-6 px-3 text-xs text-muted-foreground">
		<a href="/admin/about" class="hover:text-foreground hover:underline" onclick={onnavigate}>About and licence</a>
	</p>
</nav>
