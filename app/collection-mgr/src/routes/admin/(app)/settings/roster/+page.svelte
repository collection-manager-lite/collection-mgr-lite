<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { WEEKDAYS } from '#lib/roster.ts';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	let f = $state(structuredClone(data.roster));
	$effect(() => {
		f = structuredClone(data.roster);
	});
	// svelte-ignore state_referenced_locally
	let rosterOn = $state(data.rosterOn);
	$effect(() => {
		rosterOn = data.rosterOn;
	});
	let newDuty = $state('');
	let renaming = $state<number | null>(null);
	const hours = Array.from({ length: 24 }, (_, h) => h);
	const hh = (h: number) => `${String(h).padStart(2, '0')}:00`;
</script>

<PageHeader title="Roster" description="The Duties list, how far ahead repeats are made, the calendar's hours, and roster emails." helpTopic="settings-roster" />

<form method="POST" action="?/toggle" use:enhance={withToast()} class="mb-6 grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div class="flex gap-4">
		<Switch id="staffRoster" name="staffRoster" bind:checked={rosterOn} class="mt-0.5" />
		<div class="grid flex-1 gap-1">
			<Label for="staffRoster">Staff roster <Badge variant={rosterOn ? 'success' : 'secondary'}>{rosterOn ? 'On' : 'Off'}</Badge></Label>
			<p class="text-sm text-muted-foreground">
				Who is on which duty and when, unavailable time, messages to the roster managers, roster emails and calendar links. Adds Roster and Messages to the menu. While it is off,
				those are hidden, Staff accounts see only their profile and help, and nothing is deleted.
			</p>
		</div>
	</div>
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" onclick={() => (rosterOn = data.rosterOn)}>Cancel</Button>
		<Button type="submit">Save</Button>
	</div>
</form>

<section class="mb-6 grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div>
		<h2 class="text-lg font-semibold">Duties</h2>
		<p class="text-sm text-muted-foreground">What people can be rostered on. Retired duties stay on past entries but cannot be picked for new ones.</p>
	</div>
	<ul class="divide-y rounded-lg border">
		{#each data.duties as d (d.id)}
			<li class="flex flex-wrap items-center gap-2 px-3 py-2">
				{#if renaming === d.id}
					<form method="POST" action="?/updateDuty" use:enhance={withToast({ onSuccess: () => (renaming = null) })} class="flex flex-1 gap-2">
						<input type="hidden" name="id" value={d.id} />
						<Input name="name" value={d.name} required maxlength={80} aria-label="Duty name" class="max-w-xs" />
						<Button type="submit" size="sm">Save</Button>
						<Button variant="outline" size="sm" onclick={() => (renaming = null)}>Cancel</Button>
					</form>
				{:else}
					<span class={['flex-1 text-sm', !d.active && 'text-muted-foreground line-through']}>{d.name}</span>
					{#if !d.active}<Badge variant="secondary">Retired</Badge>{/if}
					<Button variant="outline" size="sm" onclick={() => (renaming = d.id)}>Rename</Button>
					<form method="POST" action="?/updateDuty" use:enhance={withToast()}>
						<input type="hidden" name="id" value={d.id} />
						<input type="hidden" name="active" value={d.active ? 'false' : 'true'} />
						<Button type="submit" variant="outline" size="sm">{d.active ? 'Retire' : 'Restore'}</Button>
					</form>
				{/if}
			</li>
		{:else}
			<li class="px-3 py-4 text-sm text-muted-foreground">No duties yet. Add the first one below.</li>
		{/each}
	</ul>
	<form method="POST" action="?/addDuty" use:enhance={withToast({ onSuccess: () => (newDuty = '') })} class="flex gap-2">
		<Input name="name" bind:value={newDuty} required maxlength={80} placeholder="For example: School groups" aria-label="New duty" class="max-w-xs" />
		<Button type="submit" variant="outline" disabled={!newDuty.trim()}>Add duty</Button>
	</form>
</section>

<form method="POST" action="?/save" use:enhance={withToast()} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Calendar</h2>
		<div class="grid gap-2 sm:max-w-md">
			<Label for="weeksAhead">Make repeating duties this many weeks ahead</Label>
			<Input id="weeksAhead" name="weeksAhead" type="number" min={1} max={104} bind:value={f.weeksAhead} required class="sm:max-w-32" />
			<p class="text-xs text-muted-foreground">Repeats (such as every Saturday) appear on the roster this far ahead, and more are added each day. 12 at install.</p>
		</div>
		<div class="grid gap-4 sm:grid-cols-2 sm:max-w-md">
			<div class="grid gap-2">
				<Label for="dayStartHour">Day starts at</Label>
				<NativeSelect id="dayStartHour" name="dayStartHour" bind:value={f.dayStartHour} class="w-full">{#each hours as h (h)}<option value={h}>{hh(h)}</option>{/each}</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="dayEndHour">Day ends at</Label>
				<NativeSelect id="dayEndHour" name="dayEndHour" bind:value={f.dayEndHour} class="w-full">{#each [...hours.slice(1), 24] as h (h)}<option value={h}>{h === 24 ? 'Midnight' : hh(h)}</option>{/each}</NativeSelect>
			</div>
		</div>
		<p class="-mt-2 text-xs text-muted-foreground">The hours the Week and Day views show. Duties outside them still show; the view grows to fit. 07:00 to 19:00 at install.</p>
		<div class="flex gap-4">
			<Switch id="calendarFeeds" name="calendarFeeds" bind:checked={f.calendarFeeds} class="mt-0.5" />
			<div class="grid gap-1">
				<Label for="calendarFeeds">Allow calendar links</Label>
				<p class="text-sm text-muted-foreground">People can make a private link in Profile to see their duties in Google, Apple or Outlook calendars. Turning this off stops every link working.</p>
			</div>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Roster emails</h2>
		<p class="text-sm text-muted-foreground">Each person chooses in Profile. These are the starting choices for people who have not chosen, and the times emails go out ({WEEKDAYS[f.digestDay]} and hours in the Regional time zone).</p>
		<div class="grid gap-2 sm:max-w-xs">
			<Label for="defaultNotify">Starting email choice</Label>
			<NativeSelect id="defaultNotify" name="defaultNotify" bind:value={f.defaultNotify} class="w-full">
				<option value="off">Off</option>
				<option value="immediate">Straight away</option>
				<option value="daily">Daily summary</option>
				<option value="weekly">Weekly summary</option>
			</NativeSelect>
			<p class="text-xs text-muted-foreground">Off at install.</p>
		</div>
		<div class="flex gap-4">
			<Switch id="defaultReminder" name="defaultReminder" bind:checked={f.defaultReminder} class="mt-0.5" />
			<div class="grid gap-1">
				<Label for="defaultReminder">Remind people the day before a duty, unless they choose otherwise</Label>
				<p class="text-sm text-muted-foreground">Off at install.</p>
			</div>
		</div>
		<div class="grid gap-4 sm:grid-cols-3">
			<div class="grid gap-2">
				<Label for="digestHour">Summaries go out at</Label>
				<NativeSelect id="digestHour" name="digestHour" bind:value={f.digestHour} class="w-full">{#each hours as h (h)}<option value={h}>{hh(h)}</option>{/each}</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="digestDay">Weekly summaries on</Label>
				<NativeSelect id="digestDay" name="digestDay" bind:value={f.digestDay} class="w-full">{#each WEEKDAYS as w, i (w)}<option value={i}>{w}</option>{/each}</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="reminderHour">Reminders go out at</Label>
				<NativeSelect id="reminderHour" name="reminderHour" bind:value={f.reminderHour} class="w-full">{#each hours as h (h)}<option value={h}>{hh(h)}</option>{/each}</NativeSelect>
			</div>
		</div>
		<p class="text-xs text-muted-foreground">At install: summaries at 07:00, weekly ones on Monday, reminders at 17:00 the day before. Emails use the mail server in Settings, Email.</p>
	</section>

	<div class="flex justify-end gap-2">
		<Button variant="outline" onclick={() => (f = structuredClone(data.roster))}>Cancel</Button>
		<Button type="submit">Save roster settings</Button>
	</div>
</form>
