<script lang="ts">
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import StageCard from '#lib/components/stage-card.svelte';
	import { formatDateTime } from '#lib/format.ts';

	let { data } = $props();

	const hour = $derived(
		Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hourCycle: 'h23', timeZone: data.timeZone }).format(new Date()))
	);
	const greeting = $derived(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
	const soon = 'Arrives in the next build phase';

	const describe = (r: (typeof data.recent)[number]) => {
		const what: Record<string, string> = { user: 'User', location: 'Location' };
		const groups: Record<string, string> = {
			branding: 'Branding',
			email: 'Email settings',
			features: 'Features',
			regional: 'Regional defaults',
			numbering: 'Numbering',
			records: 'New record defaults',
			system: 'Setup',
			mediaSizes: 'Media sizes'
		};
		const verb: Record<string, string> = {
			create: 'added',
			update: 'changed',
			retire: 'retired',
			restore: 'restored',
			reorder: 'reordered'
		};
		if (r.table === 'setting') return r.recordId === 'system' ? 'Setup completed' : `${groups[r.recordId] ?? r.recordId} changed`;
		if (r.action === 'recovery-code') return `Recovery sign in code printed for ${r.label}`;
		const name = `${what[r.table] ?? r.table} ${r.label}`;
		return `${name} ${verb[r.action] ?? r.action}`;
	};
</script>

<PageHeader
	title="{greeting}, {data.user.firstName}"
	description="Here is where every object in the collection sits today."
	helpTopic="dashboard"
/>

<IntroBanner id="dashboard">
	Each card is one stage in an object's life, from arrival to exit. Press <strong>?</strong> on any card to learn what it is for.
</IntroBanner>

<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
	<StageCard
		stage={1}
		title="Object entry"
		count={0}
		countLabel="objects in onboarding"
		helpTopic="stage-object-entry"
		rows={[
			{ label: 'Received, not yet reviewed', value: 0 },
			{ label: 'Under review', value: 0 },
			{ label: 'Waiting more than 30 days', value: 0 }
		]}
		note={soon}
	/>
	<StageCard
		stage={2}
		title="Acquisition and accessioning"
		count={0}
		countLabel="awaiting a decision"
		helpTopic="stage-accessioning"
		rows={[
			{ label: 'Approved, needs accession number', value: 0 },
			{ label: 'Accessioned this year', value: 0 },
			{ label: 'Last accession number', value: 'None yet' }
		]}
		note={soon}
	/>
	<StageCard
		stage={3}
		title="Cataloguing"
		count={0}
		countLabel="accessioned objects"
		helpTopic="stage-cataloguing"
		rows={[
			{ label: 'Records complete', value: '0%' },
			{ label: 'Missing description or type', value: 0 },
			{ label: 'Valuation older than 5 years', value: 0 }
		]}
		note={soon}
	/>
	<StageCard
		stage={4}
		title="Locations and movement"
		count={data.counts.locations}
		countLabel={data.counts.locations === 1 ? 'location' : 'locations'}
		helpTopic="stage-locations"
		rows={[
			{ label: 'Public display locations', value: data.counts.displayLocations },
			{ label: 'Objects in storage', value: 0 },
			{ label: 'Objects still in Intake', value: 0 }
		]}
		link={data.user.role === 'admin' ? { href: '/admin/locations', label: 'Open locations' } : null}
	/>
	<StageCard
		stage={5}
		title="Media and publishing"
		count={0}
		countLabel="images and files"
		helpTopic="stage-media"
		rows={[
			{ label: 'Objects without a primary image', value: 0 },
			{ label: 'Objects marked Public', value: 0 },
			{ label: 'Public website', value: data.features.publicWebsite ? 'On' : 'Off' }
		]}
		note={soon}
	/>
	<StageCard
		stage={6}
		title="Object exit"
		count={0}
		countLabel="exits in progress"
		helpTopic="stage-exit"
		rows={[
			{ label: 'Exited this year', value: 0 },
			{ label: 'Returned to owner', value: 0 },
			{ label: 'Transferred or disposed', value: 0 }
		]}
		note={soon}
	/>
</div>

<section class="mt-6 rounded-xl border bg-card p-5 shadow-xs" aria-labelledby="recent">
	<h2 id="recent" class="font-semibold">Recent activity</h2>
	{#if data.recent.length}
		<ul class="mt-3 divide-y text-sm">
			{#each data.recent as r (r.id)}
				<li class="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5">
					<span>{describe(r)}</span>
					<span class="text-muted-foreground"
						>{r.firstName ? `${r.firstName} ${r.lastName}` : 'System'}, {formatDateTime(r.at, data.dateFormat, data.timeZone)}</span
					>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="mt-2 text-sm text-muted-foreground">Nothing has happened yet. Changes to records and settings will show here.</p>
	{/if}
</section>
