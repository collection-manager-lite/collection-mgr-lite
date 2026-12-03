<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import LocationSelect from '#lib/components/records/location-select.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { data } = $props();
	let busy = $state(false);
	let location = $state(data.locationId ? String(data.locationId) : '');
	let sub = $state(data.includeSublocations);

	// Ask the server about overlapping stocktakes whenever the place changes.
	$effect(() => {
		const changed = location !== (data.locationId ? String(data.locationId) : '') || sub !== data.includeSublocations;
		if (!changed) return;
		const q = new URLSearchParams();
		if (location) q.set('location', location);
		q.set('sub', sub ? '1' : '0');
		goto(`?${q}`, { reset: false, replace: true });
	});
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/stocktake', label: 'Stocktake' }, { label: 'New stocktake' }]} />
<PageHeader
	title="New stocktake"
	description="Choose the location to check. The objects recorded there now become the list to find; objects moved later do not change it."
	helpTopic="stocktake"
/>

<form method="POST" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid max-w-2xl gap-5 rounded-xl border bg-card p-5 shadow-xs">
	<div class="grid gap-2">
		<Label for="locationId">Location to check</Label>
		<LocationSelect locations={data.locations} bind:value={location} placeholder="Choose a location" required />
		<p class="text-xs text-muted-foreground">A room, store, cabinet or display case. Objects out on loan are not included.</p>
	</div>
	<div class="flex items-start gap-3">
		<Checkbox id="includeSublocations" name="includeSublocations" bind:checked={sub} />
		<div class="grid gap-1">
			<Label for="includeSublocations">Include sub-locations</Label>
			<p class="text-xs text-muted-foreground">Also check every shelf, bay or box inside this location. Turn off to check only objects recorded at this exact place.</p>
		</div>
	</div>
	{#if data.overlap.length}
		<Alert variant="warning">
			<TriangleAlert />
			<p>
				{data.overlap.map((o) => o.number).join(', ')}
				{data.overlap.length === 1 ? 'is' : 'are'} already in progress for some of these places. You can still start this one; each stocktake keeps its own list and results.
			</p>
		</Alert>
	{/if}
	<div class="grid gap-2">
		<Label for="name">Name (optional)</Label>
		<Input id="name" name="name" maxlength={200} placeholder="For example Annual check 2026" />
	</div>
	<div class="grid gap-2">
		<Label for="notes">Notes (optional)</Label>
		<Textarea id="notes" name="notes" rows={3} maxlength={5000} placeholder="Who is helping, anything to look out for" />
	</div>
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" href="/admin/stocktake">Cancel</Button>
		<Button type="submit" disabled={busy || !location}>Start stocktake</Button>
	</div>
</form>
