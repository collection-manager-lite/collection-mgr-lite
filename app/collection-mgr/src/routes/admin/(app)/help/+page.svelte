<script lang="ts">
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { allHelp } from '#lib/help.ts';
	import { resetIntros } from '#lib/intro.ts';

	let { data } = $props();
	let q = $state('');
	const topics = allHelp().filter((t) => !t.title.startsWith('_'));
	const shown = $derived(
		topics.filter((t) => {
			const s = q.trim().toLowerCase();
			if (data.user.role !== 'admin' && t.section === 'Admin guide') return false;
			return !s || `${t.title} ${t.summary} ${t.body}`.toLowerCase().includes(s);
		})
	);
	const sections = $derived([...new Set(shown.map((t) => t.section))]);
</script>

<PageHeader title="Help Centre" description="Plain language guides for every part of the app." helpTopic="help-centre">
	{#snippet actions()}<Button variant="outline" onclick={resetIntros}>Show intro tips again</Button><Button variant="outline" href="/admin/about">About this app</Button>{/snippet}
</PageHeader>

<Input bind:value={q} placeholder="Search help" aria-label="Search help" class="mb-6 max-w-md" />

{#each sections as section (section)}
	<section class="mb-6">
		<h2 class="mb-2 text-sm font-semibold tracking-wide text-muted-foreground uppercase">{section}</h2>
		<ul class="grid gap-2 md:grid-cols-2">
			{#each shown.filter((t) => t.section === section) as t (t.id)}
				<li>
					<a href="/admin/help/{t.id}" class="block h-full rounded-xl border bg-card p-4 shadow-xs transition hover:border-primary/50">
						<span class="font-medium">{t.title}</span>
						{#if t.summary}<span class="mt-1 block text-sm text-muted-foreground">{t.summary}</span>{/if}
					</a>
				</li>
			{/each}
		</ul>
	</section>
{:else}
	<p class="text-sm text-muted-foreground">No help topics match "{q}".</p>
{/each}
