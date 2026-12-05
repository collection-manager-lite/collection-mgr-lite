<script lang="ts">
	import { enhance } from '$app/forms';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import CircleHelp from '@lucide/svelte/icons/circle-help';
	import LogOut from '@lucide/svelte/icons/log-out';
	import Menu from '@lucide/svelte/icons/menu';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Search from '@lucide/svelte/icons/search';
	import Sun from '@lucide/svelte/icons/sun';
	import UserRound from '@lucide/svelte/icons/user-round';
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import { setMode, userPrefersMode } from 'mode-watcher';
	import BrandMark from './brand-mark.svelte';
	import SideNav from './side-nav.svelte';
	import { roleLabel } from '#lib/roster.ts';

	type Brand = { orgName: string; initials: string; hasLogoLight: boolean; hasLogoDark: boolean; version: string };
	type HeaderUser = { id: string; firstName: string; lastName: string; role: string; image: string | null; jobRole: string | null };
	let {
		brand,
		user,
		unread = 0,
		rosterOn = false,
		messagesOn = false
	}: { brand: Brand; user: HeaderUser; unread?: number; rosterOn?: boolean; messagesOn?: boolean } = $props();
	const isStaff = $derived(user.role === 'staff');

	let menuOpen = $state(false);
	const fullName = $derived(`${user.firstName} ${user.lastName}`.trim());
	let signOutForm = $state<HTMLFormElement | null>(null);

	const themes = [
		{ value: 'light', label: 'Light', icon: Sun },
		{ value: 'dark', label: 'Dark', icon: Moon },
		{ value: 'system', label: 'System', icon: Monitor }
	] as const;

</script>

<header class="sticky top-0 z-40 flex h-16 items-center gap-3 bg-brand-header px-3 text-brand-header-fg sm:px-6">
	<Sheet.Root bind:open={menuOpen}>
		<Sheet.Trigger
			class={['inline-flex size-11 items-center justify-center rounded-md hover:bg-white/10 lg:hidden', isStaff && 'max-sm:hidden']}
			aria-label="Open menu"
		>
			<Menu class="size-5" />
		</Sheet.Trigger>
		<Sheet.Content side="left" class="bg-sidebar p-0 pt-14">
			<Sheet.Title class="sr-only">Menu</Sheet.Title>
			<SideNav isAdmin={user.role === 'admin'} {isStaff} {unread} {rosterOn} {messagesOn} onnavigate={() => (menuOpen = false)} />
		</Sheet.Content>
	</Sheet.Root>

	<a href="/admin" class="flex min-w-0 items-center gap-3">
		<BrandMark {brand} />
		<span class="min-w-0 leading-tight">
			<span class="block truncate font-semibold">{brand.orgName}</span>
			<span class="block truncate text-xs opacity-85">Collection Manager Lite</span>
		</span>
	</a>

	{#if !isStaff}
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
	{/if}
	<div class={['ml-auto flex items-center', !isStaff && 'md:ml-0']}>
		<DropdownMenu.Root>
			<DropdownMenu.Trigger
				class="inline-flex size-11 items-center justify-center rounded-full hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white/60 focus-visible:outline-none data-[state=open]:bg-white/10"
				aria-label="Account menu for {fullName}"
				title="{fullName}, {roleLabel(user.role)}"
			>
				<UserAvatar {user} class="bg-white/20" />
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end" class="min-w-56">
				<DropdownMenu.Label class="flex items-center gap-2.5 py-1.5 font-normal">
					<UserAvatar {user} class="size-8 text-xs" />
					<span class="min-w-0 leading-tight">
						<span class="block truncate text-sm font-medium text-foreground">{fullName}</span>
						<span class="block truncate text-xs text-muted-foreground"
							>{user.jobRole ? `${user.jobRole} · ` : ''}{roleLabel(user.role)}</span
						>
					</span>
				</DropdownMenu.Label>
				<DropdownMenu.Separator />
				<DropdownMenu.Item>
					{#snippet child({ props })}<a href="/admin/profile" {...props}><UserRound /> Profile</a>{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Item>
					{#snippet child({ props })}<a href="/admin/help" {...props}><CircleHelp /> Help</a>{/snippet}
				</DropdownMenu.Item>
				<DropdownMenu.Separator />
				<DropdownMenu.Group>
					<DropdownMenu.GroupHeading class="text-xs font-normal text-muted-foreground">Theme</DropdownMenu.GroupHeading>
					<DropdownMenu.RadioGroup value={userPrefersMode.current} onValueChange={(v) => setMode(v as 'light' | 'dark' | 'system')}>
						{#each themes as t (t.value)}
							<DropdownMenu.RadioItem value={t.value}><t.icon /> {t.label}</DropdownMenu.RadioItem>
						{/each}
					</DropdownMenu.RadioGroup>
				</DropdownMenu.Group>
				<DropdownMenu.Separator />
				<DropdownMenu.Item onSelect={() => signOutForm?.requestSubmit()}>
					<LogOut /> Log out
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
		<form bind:this={signOutForm} method="POST" action="/admin/signout" use:enhance class="hidden"></form>
	</div>
</header>
