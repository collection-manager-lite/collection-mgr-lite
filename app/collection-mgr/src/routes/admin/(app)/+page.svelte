<script lang="ts">
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import CollapsibleCard from '#lib/components/records/collapsible-card.svelte';
	import StageCard from '#lib/components/stage-card.svelte';
	import { formatDateTime } from '#lib/format.ts';

	let { data } = $props();

	const hour = $derived(
		Number(new Intl.DateTimeFormat('en-AU', { hour: 'numeric', hourCycle: 'h23', timeZone: data.timeZone }).format(new Date()))
	);
	const greeting = $derived(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
	const o = $derived(data.objects);

	const describe = (r: (typeof data.recent)[number]) => {
		const what: Record<string, string> = {
			user: 'User',
			location: 'Location',
			object: 'Object',
			media: 'Media',
			lookup: 'Pick list value',
			rights: 'Rights statement',
			collection_group: 'Collection',
			valuation: 'Valuation',
			story: 'Story',
			party: 'Contact',
			site_build: 'Website version',
			import_batch: 'CSV import'
		};
		const groups: Record<string, string> = {
			branding: 'Branding',
			email: 'Email settings',
			features: 'Features',
			regional: 'Regional defaults',
			numbering: 'Numbering',
			records: 'New record defaults',
			system: 'Setup',
			mediaSizes: 'Media sizes',
			customFields: 'Custom fields',
			licensing: 'Licence defaults',
			website: 'Website settings'
		};
		const verb: Record<string, string> = {
			create: 'added',
			update: 'changed',
			retire: 'retired',
			restore: 'restored',
			reorder: 'reordered',
			status: 'moved to review',
			approve: 'approved',
			decline: 'declined',
			'undo-decision': 'decision undone',
			accession: 'accessioned',
			'accession-number': 'accession number changed',
			move: 'moved',
			delete: 'deleted',
			primary: 'made primary',
			regenerate: 'sizes made again',
			publish: 'publish started',
			rollback: 'restored (rollback)',
			'exit-start': 'exit started',
			'exit-cancel': 'exit cancelled',
			exit: 'exited',
			'exit-reverse': 'exit reversed',
			import: 'imported',
			'import-undo': 'import undone'
		};
		if (r.table === 'setting') return r.recordId === 'system' ? 'Setup completed' : `${groups[r.recordId] ?? r.recordId} changed`;
		if (r.action === 'recovery-code') return `Recovery sign in code printed for ${r.label}`;
		const name = `${what[r.table] ?? r.table} ${r.label}`;
		return `${name} ${verb[r.action] ?? r.action}`;
	};
</script>

<PageHeader
	title="{greeting}, {data.user.firstName}"
	tabTitle=""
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
		count={o.received + o.review}
		countLabel="objects waiting for a decision"
		helpTopic="stage-object-entry"
		rows={[
			{ label: 'Received, not yet reviewed', value: o.received },
			{ label: 'Under review', value: o.review },
			{ label: `Waiting more than ${data.waitingDays} days`, value: o.waiting, attention: o.waiting > 0 }
		]}
		link={{ href: '/admin/entry', label: 'Record or review entries' }}
	/>
	<StageCard
		stage={2}
		title="Acquisition and accessioning"
		count={o.approved}
		countLabel="approved, waiting for a number"
		helpTopic="stage-accessioning"
		rows={[
			{ label: 'Approved, needs accession number', value: o.approved, attention: o.approved > 0 },
			{ label: `Accessioned in ${data.year}`, value: o.accessionedYear },
			{ label: 'Last accession number', value: o.lastAccession ?? 'None yet' }
		]}
		link={{ href: '/admin/accessioning', label: 'Accession objects' }}
	/>
	<StageCard
		stage={3}
		title="Cataloguing"
		count={o.accessioned}
		countLabel="accessioned objects"
		helpTopic="stage-cataloguing"
		rows={[
			{ label: 'Records complete', value: o.accessioned ? `${Math.round(((o.accessioned - Math.max(o.missingCore, o.noImage)) / o.accessioned) * 100)}%` : 'None yet' },
			{ label: 'Missing description or type', value: o.missingCore, attention: o.missingCore > 0 },
			{ label: `Valuation older than ${data.valuationYears} years`, value: o.valuationOld, attention: o.valuationOld > 0 }
		]}
		link={{ href: '/admin/objects', label: 'Find an object' }}
	/>
	<StageCard
		stage={4}
		title="Locations and movement"
		count={data.counts.locations}
		countLabel={data.counts.locations === 1 ? 'location' : 'locations'}
		helpTopic="stage-locations"
		rows={[
			{ label: 'Public display locations', value: data.counts.displayLocations },
			{ label: 'Objects in the collection', value: o.accessioned },
			{ label: 'Objects still in Intake', value: o.inIntake, attention: o.inIntake > 0 }
		]}
		link={{ href: '/admin/movement', label: 'Move objects' }}
	/>
	<StageCard
		stage={5}
		title="Media and publishing"
		count={data.media.total}
		countLabel="images and files"
		helpTopic="stage-media"
		rows={[
			{ label: 'Objects without a primary image', value: o.noImage, attention: o.noImage > 0 },
			{ label: 'Objects marked Public', value: o.publicCount },
			{ label: `Public website ${data.features.publicWebsite ? 'on' : 'off'}: changes not yet published`, value: data.siteChanges, attention: data.siteChanges > 0 }
		]}
		link={{ href: '/admin/website', label: 'Publish website' }}
	/>
	<StageCard
		stage={6}
		title="Object exit"
		count={data.exits.progress}
		countLabel={data.exits.progress === 1 ? 'exit in progress' : 'exits in progress'}
		helpTopic="stage-exit"
		rows={[
			{ label: 'Declined, waiting to be returned', value: data.exits.declined, attention: data.exits.declined > 0 },
			{ label: 'Exits past their leaving date', value: data.exits.overdue, attention: data.exits.overdue > 0 },
			{ label: `Exited in ${data.year}`, value: data.exits.exitedYear }
		]}
		link={{ href: '/admin/exits', label: 'Manage exits' }}
	/>
</div>

<!-- Stories run across every stage, so their card sits beside Recent activity rather than among the six stage cards. -->
<div class="mt-6 grid items-start gap-4 xl:grid-cols-3">
	<StageCard
		kicker="Every stage"
		cardKey="stories"
		title="Stories"
		count={data.stories.total}
		countLabel={data.stories.total === 1 ? 'story' : 'stories'}
		helpTopic="stories"
		rows={[
			{ label: 'Objects with stories', value: data.stories.objects },
			{ label: 'Stories on the website', value: data.stories.published },
			{ label: 'Public, but the object is not', value: data.stories.hidden, attention: data.stories.hidden > 0 }
		]}
		link={{ href: '/admin/stories', label: 'Manage stories' }}
	/>
	<div class="xl:col-span-2">
		<CollapsibleCard id="dashboard.recent" title="Recent activity">
			{#if data.recent.length}
				<ul class="-mt-1 divide-y text-sm">
					{#each data.recent as r (r.id)}
						<li class="flex flex-wrap justify-between gap-x-4 gap-y-0.5 py-2.5">
							{#if r.href}<a href={r.href} class="hover:underline">{describe(r)}</a>{:else}<span>{describe(r)}</span>{/if}
							<span class="text-muted-foreground"
								>{r.firstName ? `${r.firstName} ${r.lastName}` : 'System'}, {formatDateTime(r.at, data.dateFormat, data.timeZone)}</span
							>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="text-sm text-muted-foreground">Nothing has happened yet. Changes to records and settings will show here.</p>
			{/if}
		</CollapsibleCard>
	</div>
</div>
