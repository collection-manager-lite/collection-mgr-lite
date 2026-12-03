<script lang="ts">
	import { enhance } from '$app/forms';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Menu from '@lucide/svelte/icons/menu';
	import Moon from '@lucide/svelte/icons/moon';
	import Search from '@lucide/svelte/icons/search';
	import Sun from '@lucide/svelte/icons/sun';
	import { toggleMode } from 'mode-watcher';
	import BrandMark from './brand-mark.svelte';
	import SideNav from './side-nav.svelte';

	type Brand = { orgName: string; initials: string; hasLogoLight: boolean; hasLogoDark: boolean; version: string };
	let { brand, user }: { brand: Brand; user: { firstName: string; lastName: string; role: string } } = $props();

	let menuOpen = $state(false);
	const initials = $derived(`${user.firstName[0] ?? ''}${user.lastName[0] ?? ''}`.toUpperCase());

	function resetIntros() {
		try {
			Object.keys(localStorage)
				.filter((k) => k.startsWith('cml-intro-'))
				.forEach((k) => localStorage.removeItem(k));
		} catch {
			/* ignore */
		}
		location.reload();
	}
</script>

<header class="sticky top-0 z-40 flex h-16 items-center gap-3 bg-brand-header px-3 text-brand-header-fg sm:px-6">
	<Sheet.Root bind:open={menuOpen}>
		<Sheet.Trigger
			class="inline-flex size-11 items-center justify-center rounded-md hover:bg-white/10 lg:hidden"
			aria-label="Open menu"
		>
			<Menu class="size-5" />
		</Sheet.Trigger>
		<Sheet.Content side="left" class="bg-sidebar p-0 pt-14">
			<Sheet.Title class="sr-only">Menu</Sheet.Title>
			<SideNav isAdmin={user.role === 'admin'} onnavigate={() => (menuOpen = false)} />
		</Sheet.Content>
	</Sheet.Root>

	<a href="/admin" class="flex min-w-0 items-center gap-3">
		<BrandMark {brand} />
		<span class="min-w-0 leading-tight">
			<span class="block truncate font-semibold">{brand.orgName}</span>
			<span class="block truncate text-xs opacity-85">Collection Manager Lite</span>
		</span>
	</a>

	<form action="/admin/objects" method="GET" role="search" class="ml-auto hidden max-w-xs flex-1 md:block">
		<input type="hidden" name="status" value="all" />
		<label class="relative block">
			<span class="sr-only">Search all objects</span>
			<Search class="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 opacity-70" />
			<input
				name="q"
				type="search"
				placeholder="Search number, title, maker"
				class="h-9 w-full rounded-md border border-white/25 bg-white/10 pr-3 pl-8 text-sm placeholder:text-current placeholder:opacity-70 focus:bg-white/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
			/>
		</label>
	</form>
	<div class="ml-auto flex items-center gap-1 sm:gap-2 md:ml-0">
		<a href="/admin/help" class="hidden h-10 items-center gap-1.5 rounded-md px-3 text-sm hover:bg-white/10 sm:inline-flex">
			<CircleHelp class="size-[18px]" /> Help
		</a>
		<button
			onclick={toggleMode}
			class="inline-flex size-10 items-center justify-center rounded-md border border-white/25 hover:bg-white/10"
			aria-label="Switch light or dark mode"
			title="Switch light or dark mode"
		>
			<Moon class="size-[18px] dark:hidden" />
			<Sun class="hidden size-[18px] dark:block" />
		</button>
		<div class="hidden items-center gap-2 pl-2 md:flex">
			<span class="inline-flex size-8 items-center justify-center rounded-full bg-white/20 text-xs font-semibold">{initials}</span>
			<span class="leading-tight">
				<span class="block text-sm font-medium">{user.firstName} {user.lastName}</span>
				<span class="block text-xs opacity-85">{user.role === 'admin' ? 'Admin' : 'User'}</span>
			</span>
		</div>
		<button onclick={resetIntros} class="hidden h-10 rounded-md px-2 text-xs opacity-85 hover:bg-white/10 xl:inline-flex xl:items-center"
			>Show intro tips again</button
		>
		<form method="POST" action="/admin/signout" use:enhance>
			<button class="inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-sm hover:bg-white/10 sm:px-3" aria-label="Log out">
				<LogOut class="size-[18px]" /> <span class="hidden sm:inline">Log out</span>
			</button>
		</form>
	</div>
</header>
