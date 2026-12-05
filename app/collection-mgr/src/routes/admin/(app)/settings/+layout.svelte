<script lang="ts">
	import { page } from '$app/state';
	import { cn } from '#lib/utils.ts';

	let { children } = $props();

	// Panels are added here as they are built, kept in alphabetical order.
	const panels = [
		{ href: '/admin/settings/backups', label: 'Backups' },
		{ href: '/admin/settings/branding', label: 'Branding' },
		{ href: '/admin/settings/custom-fields', label: 'Custom fields' },
		{ href: '/admin/settings/defaults', label: 'Defaults and numbering' },
		{ href: '/admin/settings/email', label: 'Email' },
		{ href: '/admin/settings/features', label: 'Features' },
		{ href: '/admin/settings/labels', label: 'Labels' },
		{ href: '/admin/settings/licences', label: 'Licences and rights' },
		{ href: '/admin/settings/loans', label: 'Loans' },
		{ href: '/admin/settings/media-sizes', label: 'Media sizes' },
		{ href: '/admin/settings/messages', label: 'Messages' },
		{ href: '/admin/settings/api', label: 'Open API' },
		{ href: '/admin/settings/pick-lists', label: 'Pick lists' },
		{ href: '/admin/settings/roster', label: 'Roster' },
		{ href: '/admin/settings/security', label: 'Sign in security' },
		{ href: '/admin/settings/stocktake', label: 'Stocktake' },
		{ href: '/admin/settings/users', label: 'Users' },
		{ href: '/admin/settings/website', label: 'Website' }
	];
</script>

<div class="flex flex-col gap-6 lg:flex-row">
	<nav aria-label="Settings" class="shrink-0 lg:w-52">
		<p class="mb-2 text-sm font-semibold text-muted-foreground lg:hidden">Settings</p>
		<ul class="flex gap-1 overflow-x-auto rounded-xl border bg-card p-2 lg:flex-col">
			{#each panels as p (p.href)}
				{@const on = page.url.pathname.startsWith(p.href)}
				<li>
					<a
						href={p.href}
						aria-current={on ? 'page' : undefined}
						class={cn(
							'block rounded-lg px-3 py-2.5 text-sm whitespace-nowrap lg:whitespace-normal',
							on ? 'bg-accent font-medium text-accent-foreground' : 'hover:bg-muted'
						)}>{p.label}</a
					>
				</li>
			{/each}
		</ul>
	</nav>
	<div class="min-w-0 flex-1">{@render children()}</div>
</div>
