<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import type { SubmitFunction } from '$app/forms';
	import DatePicker, { type DatePickerSettings } from '#lib/components/date-picker.svelte';
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { frequencyLabel, longDay, type Frequency } from '#lib/roster.ts';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { toast } from 'svelte-sonner';
	import { clashText, type RosterEntry } from './types';

	type Person = { id: string; name: string; firstName: string; lastName: string; image: string | null };
	type Clash = { day: string; unavailable: boolean; doubleBooked: boolean };

	let {
		open = $bindable(false),
		entry,
		start,
		people,
		duties,
		dates,
		manager,
		others
	}: {
		open: boolean;
		/** The entry to show or change; null to add one. */
		entry: RosterEntry | null;
		/** Starting day and time when adding. */
		start: { day: string; time: string | null };
		people: Person[];
		duties: { id: number; name: string }[];
		dates: DatePickerSettings;
		manager: boolean;
		/** Everyone else on the roster in view, to show who is on with this entry. */
		others: RosterEntry[];
	} = $props();

	const addHours = (t: string, h: number) => {
		const [hh, mm] = t.split(':').map(Number);
		return `${String(Math.min(23, hh + h)).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
	};

	let userId = $state('');
	let dutyId = $state('');
	let day = $state('');
	let from = $state('10:00');
	let to = $state('16:00');
	let note = $state('');
	let repeat = $state<'none' | Frequency>('none');
	let until = $state('');
	let scope = $state<'one' | 'following'>('one');
	let clashes = $state<Clash[] | null>(null);
	let confirmCancel = $state(false);
	let busy = $state(false);

	// Fill the form each time the sheet opens.
	$effect(() => {
		if (!open) return;
		clashes = null;
		confirmCancel = false;
		scope = 'one';
		repeat = 'none';
		until = '';
		if (entry) {
			userId = entry.userId;
			dutyId = String(entry.dutyId);
			day = entry.day;
			from = entry.start;
			to = entry.end;
			note = entry.note ?? '';
		} else {
			userId = '';
			dutyId = duties.length === 1 ? String(duties[0].id) : '';
			day = start.day;
			from = start.time ?? '10:00';
			to = start.time ? addHours(start.time, 3) : '16:00';
			note = '';
		}
	});

	const withMe = $derived(entry ? others.filter((o) => o.id !== entry.id && o.dutyId === entry.dutyId && o.day === entry.day && o.start < entry.end && entry.start < o.end) : []);
	const person = (id: string) => {
		const p = people.find((x) => x.id === id);
		return p ? { id: p.id, firstName: p.firstName, lastName: p.lastName, image: p.image } : { id, firstName: '?', lastName: '', image: null };
	};

	const submit: SubmitFunction = () => {
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'success') {
				const msg = (result.data as { ok?: string } | undefined)?.ok;
				if (msg) toast.success(msg);
				open = false;
				await update({ reset: false });
			} else if (result.type === 'failure') {
				const d = result.data as { error?: string | null; clashes?: Clash[] | null } | undefined;
				if (d?.clashes?.length) clashes = d.clashes;
				else toast.error(d?.error ?? 'That did not work.');
			} else if (result.type === 'error') toast.error('Something went wrong on the server.');
		};
	};
	const repeatLabel = (f: Frequency) => (day ? frequencyLabel(f, day) : f);
</script>

<Sheet.Root bind:open>
	<Sheet.Content class="overflow-y-auto p-6">
		{#if manager}
			<Sheet.Title class="text-lg font-semibold">{entry ? 'Change roster entry' : 'Add to the roster'}</Sheet.Title>
			<form method="POST" action={entry ? '?/update' : '?/create'} use:enhance={submit} class="mt-4 grid gap-4">
				{#if entry}<input type="hidden" name="id" value={entry.id} />{/if}
				{#if clashes}<input type="hidden" name="confirm" value="1" />{/if}
				<div class="grid gap-2">
					<Label for="r-person">Person</Label>
					<NativeSelect id="r-person" name="userId" bind:value={userId} required class="w-full" onchange={() => (clashes = null)}>
						<option value="" disabled>Choose a person</option>
						{#each people as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
					</NativeSelect>
				</div>
				<div class="grid gap-2">
					<Label for="r-duty">Duty</Label>
					<NativeSelect id="r-duty" name="dutyId" bind:value={dutyId} required class="w-full">
						<option value="" disabled>Choose a duty</option>
						{#each duties as d (d.id)}<option value={String(d.id)}>{d.name}</option>{/each}
					</NativeSelect>
					<p class="text-xs text-muted-foreground">Admins change the Duties list in Settings, Roster.</p>
				</div>
				<div class="grid gap-2">
					<Label for="r-day">Date</Label>
					<DatePicker id="r-day" name="day" bind:value={day} required {...dates} onchange={() => (clashes = null)} />
				</div>
				<div class="grid grid-cols-2 gap-3">
					<div class="grid gap-2"><Label for="r-start">Start</Label><Input id="r-start" name="start" type="time" bind:value={from} required oninput={() => (clashes = null)} /></div>
					<div class="grid gap-2"><Label for="r-end">End</Label><Input id="r-end" name="end" type="time" bind:value={to} required oninput={() => (clashes = null)} /></div>
				</div>
				{#if !entry}
					<div class="grid gap-2">
						<Label for="r-repeat">Repeat</Label>
						<NativeSelect id="r-repeat" name="repeat" bind:value={repeat} class="w-full" onchange={() => (clashes = null)}>
							<option value="none">Does not repeat</option>
							<option value="weekly">{repeatLabel('weekly')}</option>
							<option value="fortnightly">{repeatLabel('fortnightly')}</option>
							<option value="monthly">{repeatLabel('monthly')}</option>
						</NativeSelect>
					</div>
				{:else if entry.seriesId}
					<fieldset class="grid gap-2">
						<legend class="mb-1 text-sm font-medium">Change</legend>
						<p class="text-xs text-muted-foreground">{entry.repeatLabel}</p>
						<label class="flex items-center gap-2 text-sm"><input type="radio" name="scope" value="one" bind:group={scope} /> This entry only</label>
						<label class="flex items-center gap-2 text-sm"><input type="radio" name="scope" value="following" bind:group={scope} /> This and all later entries</label>
					</fieldset>
					<input type="hidden" name="repeat" value="none" />
				{/if}
				{#if (!entry && repeat !== 'none') || (entry?.seriesId && scope === 'following')}
					<div class="grid gap-2">
						<Label for="r-until">Repeat until (optional)</Label>
						<DatePicker id="r-until" name="until" bind:value={until} min={day} {...dates} />
						<p class="text-xs text-muted-foreground">Leave empty to keep repeating. Entries are made a few weeks ahead (Settings, Roster).</p>
					</div>
				{/if}
				<div class="grid gap-2">
					<Label for="r-note">Note (optional)</Label>
					<Textarea id="r-note" name="note" bind:value={note} rows={2} maxlength={500} placeholder="For example: open up and do the float" />
				</div>

				{#if clashes}
					<div class="grid gap-2 rounded-lg border border-amber-500/50 bg-warning-bg p-3 text-sm" role="alert">
						<p class="flex items-center gap-2 font-medium text-warning"><TriangleAlert class="size-4" /> {person(userId).firstName} may not be free</p>
						<ul class="list-disc pl-5">
							{#each clashes.slice(0, 8) as c (c.day)}<li>{longDay(c.day)}: {clashText(c).toLowerCase()}</li>{/each}
							{#if clashes.length > 8}<li>and {clashes.length - 8} more days</li>{/if}
						</ul>
						<p class="text-muted-foreground">Save anyway to roster them; the entry shows a warning badge.</p>
					</div>
				{/if}

				<div class="flex flex-wrap justify-end gap-2 border-t pt-4">
					{#if entry}
						<Button variant="outline" class="mr-auto text-destructive" onclick={() => (confirmCancel = !confirmCancel)}>Cancel duty</Button>
					{/if}
					<Button variant="outline" onclick={() => (open = false)}>Close</Button>
					<Button type="submit" disabled={busy}>{clashes ? 'Save anyway' : entry ? 'Save' : 'Add to roster'}</Button>
				</div>
			</form>
			{#if entry && confirmCancel}
				<form method="POST" action="?/cancel" use:enhance={submit} class="mt-4 grid gap-3 rounded-lg border border-destructive/40 p-3 text-sm">
					<input type="hidden" name="id" value={entry.id} />
					<p class="font-medium">Cancel {entry.dutyName} on {longDay(entry.day)}?</p>
					{#if entry.seriesId}
						<label class="flex items-center gap-2"><input type="radio" name="scope" value="one" checked /> This entry only</label>
						<label class="flex items-center gap-2"><input type="radio" name="scope" value="following" /> This and all later entries (ends the repeat)</label>
					{/if}
					<p class="text-muted-foreground">Cancelled entries leave the roster but are kept in the history. {entry.mine ? '' : `${person(entry.userId).firstName} is told if they get roster emails.`}</p>
					<div class="flex justify-end"><Button type="submit" variant="destructive" disabled={busy}>Cancel duty</Button></div>
				</form>
			{/if}
		{:else if entry}
			<Sheet.Title class="text-lg font-semibold">{entry.dutyName}</Sheet.Title>
			<div class="mt-4 grid gap-4 text-sm">
				<div class="flex items-center gap-3">
					<UserAvatar user={person(entry.userId)} />
					<div>
						<p class="font-medium">{entry.personName}{entry.mine ? ' (you)' : ''}</p>
						<p class="text-muted-foreground">{longDay(entry.day)}, {entry.start} to {entry.end}</p>
					</div>
				</div>
				{#if entry.repeatLabel}<p class="text-muted-foreground">{entry.repeatLabel}</p>{/if}
				{#if entry.note}<p class="rounded-lg bg-muted p-3">{entry.note}</p>{/if}
				{#if entry.mine && clashText(entry)}<p class="text-warning">{clashText(entry)}</p>{/if}
				<div>
					<p class="mb-2 font-medium">Also on this duty at the same time</p>
					{#if withMe.length}
						<ul class="grid gap-2">
							{#each withMe as o (o.id)}
								<li class="flex items-center gap-2"><UserAvatar user={person(o.userId)} class="size-7 text-xs" /> {o.personName} <span class="text-muted-foreground">{o.start} to {o.end}</span></li>
							{/each}
						</ul>
					{:else}
						<p class="text-muted-foreground">Nobody else.</p>
					{/if}
				</div>
				<div class="flex flex-wrap justify-end gap-2 border-t pt-4">
					<Button variant="outline" onclick={() => (open = false)}>Close</Button>
					{#if entry.mine && page.data.messagesOn}
						<Button href="/admin/messages/new?subject={encodeURIComponent(`${entry.dutyName} on ${longDay(entry.day)}`)}">Ask for a change</Button>
					{/if}
				</div>
			</div>
		{/if}
	</Sheet.Content>
</Sheet.Root>
