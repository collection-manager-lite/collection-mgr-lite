<script lang="ts">
	import { page } from '$app/state';
	import { cn } from '#lib/utils.ts';
	import { adminNav, mainNav } from './nav';

	let { isAdmin, onnavigate }: { isAdmin: boolean; onnavigate?: () => void } = $props();

	type Item = { href: string; exact?: boolean; notPrefix?: string; alsoFor?: string[] };
	function active(item: Item) {
		const p = page.url.pathname;
		const under = (href: string) => p === href || p.startsWith(href + '/');
		if (item.alsoFor?.some(under)) return true;
		if (item.exact) return p === item.href;
		if (item.notPrefix && p.startsWith(item.notPrefix)) return false;
		return under(item.href);
	}
	const linkClass = (on: boolean, child = false) =>
		cn(
			'flex items-center gap-3 rounded-lg text-sm font-medium transition-colors',
			child ? 'h-9 pr-3 pl-10' : 'h-11 px-3',
			on ? 'bg-accent text-accent-foreground' : 'text-foreground/80 hover:bg-muted hover:text-foreground'
		);
</script>

<nav aria-label="Main" class="flex flex-col gap-1 p-3">
	{#each mainNav as item (item.href)}
		<a href={item.href} class={linkClass(active(item))} aria-current={active(item) ? 'page' : undefined} onclick={onnavigate}>
			<item.icon class="size-[18px]" />
			{item.label}
		</a>
		{#each item.children ?? [] as child (child.href)}
			<a href={child.href} class={linkClass(active(child), true)} aria-current={active(child) ? 'page' : undefined} onclick={onnavigate}>
				<child.icon class="size-4" />
				{child.label}
			</a>
		{/each}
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
