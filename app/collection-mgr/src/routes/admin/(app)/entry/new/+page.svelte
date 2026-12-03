<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import LocationSelect from '#lib/components/records/location-select.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';

	let { data } = $props();
	let rows = $state([{ key: 1 }]);
	let next = 2;
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let locationId = $state(data.display.intakeLocationId ? String(data.display.intakeLocationId) : '');
	const activeReasons = $derived(data.lookups.entry_reason.filter((x) => x.active));
	const activeTypes = $derived(data.lookups.object_type.filter((x) => x.active));
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: '/admin/entry', label: 'Object entry' }, { label: 'New entry' }]} />
<PageHeader title="Record a new entry" description="Something has arrived. Record who brought it, when and why." helpTopic="object-entry-new" />

<form method="POST" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">Who brought it</h2>
			<p class="text-sm text-muted-foreground">Contact details are for staff only. They never appear on the website or in the API.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="partyName">Name</Label>
				<Input id="partyName" name="partyName" list="party-list" autocomplete="off" placeholder="Person or organisation" />
				<datalist id="party-list">{#each data.parties as p (p.id)}<option value={p.name}></option>{/each}</datalist>
				<p class="text-xs text-muted-foreground">Start typing to pick someone already recorded. Leave empty if unknown.</p>
			</div>
			<div class="grid gap-2">
				<Label for="partyKind">This is</Label>
				<NativeSelect class="w-full" id="partyKind" name="partyKind">
					<option value="person">A person</option>
					<option value="organisation">An organisation</option>
					<option value="unknown">Not known</option>
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="partyEmail">Email (optional)</Label>
				<Input id="partyEmail" name="partyEmail" type="email" autocomplete="off" />
			</div>
			<div class="grid gap-2">
				<Label for="partyPhone">Phone (optional)</Label>
				<Input id="partyPhone" name="partyPhone" type="tel" autocomplete="off" />
			</div>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">When and why</h2>
		<div class="grid gap-4 md:grid-cols-3">
			<div class="grid gap-2">
				<Label for="entryDate">Date it arrived</Label>
				<DatePicker id="entryDate" name="entryDate" value={data.today} max={data.today} required {...data.dates} />
			</div>
			<div class="grid gap-2">
				<Label for="entryReasonId">Reason</Label>
				<NativeSelect class="w-full" id="entryReasonId" name="entryReasonId">
					{#each activeReasons as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="locationId">Where it is now</Label>
				<LocationSelect locations={data.locations.filter((l) => !l.onLoan)} bind:value={locationId} />
				<p class="text-xs text-muted-foreground">Usually Intake. You can move it later.</p>
			</div>
		</div>
		<div class="grid gap-2">
			<Label for="entryNote">Notes (optional)</Label>
			<Textarea id="entryNote" name="entryNote" rows={2} placeholder="Anything the owner told you, conditions they asked for, and so on" />
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">What arrived</h2>
			<p class="text-sm text-muted-foreground">
				One row per object. Everything here shares one receipt number, and each object gets its own permanent object number.
			</p>
		</div>
		{#each rows as row, i (row.key)}
			<fieldset class="grid gap-3 rounded-lg border p-4 md:grid-cols-[1fr_14rem_auto]">
				<legend class="px-1 text-sm font-medium">Object {i + 1}</legend>
				<div class="grid gap-2">
					<Label for="title-{row.key}">Title</Label>
					<Input id="title-{row.key}" name="title" required={i === 0} placeholder="For example: Wedding dress and veil, 1948" />
				</div>
				<div class="grid gap-2">
					<Label for="type-{row.key}">Object type</Label>
					<NativeSelect class="w-full" id="type-{row.key}" name="objectTypeId">
						<option value="">Not sure yet</option>
						{#each activeTypes as t (t.id)}<option value={String(t.id)}>{t.label}</option>{/each}
					</NativeSelect>
				</div>
				<div class="flex items-end">
					{#if rows.length > 1}
						<Button variant="ghost" size="icon" aria-label="Remove object {i + 1}" onclick={() => (rows = rows.filter((r) => r.key !== row.key))}><X /></Button>
					{/if}
				</div>
				<div class="grid gap-2 md:col-span-3">
					<Label for="desc-{row.key}">Short description (optional)</Label>
					<Textarea id="desc-{row.key}" name="description" rows={2} />
				</div>
			</fieldset>
		{/each}
		<div>
			<Button variant="outline" onclick={() => (rows = [...rows, { key: next++ }])}><Plus /> Add another object</Button>
		</div>
	</section>

	<div class="flex justify-end gap-2">
		<Button variant="ghost" href="/admin/entry">Cancel</Button>
		<Button type="submit" disabled={busy}>Record entry</Button>
	</div>
</form>
