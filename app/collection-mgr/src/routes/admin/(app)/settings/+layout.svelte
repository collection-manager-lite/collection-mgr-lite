<script lang="ts">
	import { page } from '$app/state';
	import { cn } from '#lib/utils.ts';

	let { children } = $props();

	// Panels are added here as they are built. Media sizes, Pick lists, Custom
	// fields, Licences and rights and Backups arrive in later phases.
	const panels = [
		{ href: '/admin/settings/branding', label: 'Branding' },
		{ href: '/admin/settings/users', label: 'Users' },
		{ href: '/admin/settings/email', label: 'Email' },
		{ href: '/admin/settings/features', label: 'Features' },
		{ href: '/admin/settings/defaults', label: 'Defaults and numbering' }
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
