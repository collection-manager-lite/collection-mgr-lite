<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import DatePicker from '#lib/components/date-picker.svelte';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { formatDay } from '#lib/format.ts';
	import { WEEKDAYS, WEEKDAYS_SHORT } from '#lib/roster.ts';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	type Row = (typeof data.rows)[number];

	let open = $state(false);
	let editing = $state<Row | null>(null);
	let userId = $state('');
	let repeat = $state<'none' | 'weekly'>('none');
	let allDay = $state(true);
	let fromDay = $state('');
	let toDay = $state('');
	let start = $state('09:00');
	let end = $state('17:00');
	let weekdays = $state<number[]>([]);
	let reason = $state('');

	function openForm(r: Row | null) {
		editing = r;
		userId = r?.userId ?? data.user.id;
		repeat = r?.repeat ?? 'none';
		allDay = r?.allDay ?? true;
		fromDay = r?.fromDay ?? '';
		toDay = r?.toDay ?? '';
		start = r?.start ?? '09:00';
		end = r?.end ?? '17:00';
		weekdays = r ? [...r.weekdays] : [];
		reason = r?.reason ?? '';
		open = true;
	}
	const fmt = (d: string | null) => (d ? formatDay(d, data.dates.format) : '');
	function when(r: Row) {
		const times = r.allDay ? 'all day' : `${r.start} to ${r.end}`;
		if (r.repeat === 'weekly') {
			const days = r.weekdays.length === 7 ? 'Every day' : `Every ${r.weekdays.map((d) => WEEKDAYS[d]).join(', ')}`;
			return `${days}, ${times}, from ${fmt(r.fromDay)}${r.toDay ? ` until ${fmt(r.toDay)}` : ''}`;
		}
		if (r.allDay) return r.toDay && r.toDay !== r.fromDay ? `${fmt(r.fromDay)} to ${fmt(r.toDay)}, all day` : `${fmt(r.fromDay)}, all day`;
		return r.toDay && r.toDay !== r.fromDay ? `${fmt(r.fromDay)} ${r.start} to ${fmt(r.toDay)} ${r.end}` : `${fmt(r.fromDay)}, ${r.start} to ${r.end}`;
	}
	// Start weeks on the Regional week start, as the date pickers do.
	const weekOrder = $derived(Array.from({ length: 7 }, (_, i) => (i + data.dates.weekStartsOn) % 7));
</script>

<PageHeader
	title="Unavailable"
	description={data.manager ? 'Times people cannot be rostered. You can add them for anyone; others add their own.' : 'Times you cannot be rostered, once or every week. Roster managers see them when they plan the roster.'}
	helpTopic="roster-unavailable"
>
	{#snippet actions()}
		<Button variant="outline" href="/admin/roster"><ArrowLeft /> Roster</Button>
		<Button onclick={() => openForm(null)}><Plus /> Add unavailable time</Button>
	{/snippet}
</PageHeader>

<div class="mb-4 flex flex-wrap items-end gap-3">
	{#if data.manager}
		<div class="grid gap-1">
			<Label for="u-person" class="text-xs text-muted-foreground">Person</Label>
			<NativeSelect id="u-person" value={data.personId ?? ''} onchange={(e) => goto(`?person=${e.currentTarget.value}${data.past ? '&past=1' : ''}`)} class="w-52">
				<option value="">Everyone</option>
				{#each data.people as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
			</NativeSelect>
		</div>
	{/if}
	<label class="flex items-center gap-2 text-sm">
		<Switch checked={data.past} onCheckedChange={(v) => goto(`?${data.personId ? `person=${data.personId}&` : ''}${v ? 'past=1' : ''}`)} />
		Show past times
	</label>
</div>

{#if data.rows.length}
	<div class="grid gap-2">
		{#each data.rows as r (r.id)}
			<div class="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-3 shadow-xs">
				<div class="min-w-0 flex-1">
					{#if data.manager}<p class="text-sm font-medium">{r.personName}</p>{/if}
					<p class="text-sm">{when(r)}</p>
					{#if r.reason}<p class="text-xs text-muted-foreground">{r.reason}</p>{/if}
				</div>
				{#if r.repeat === 'weekly'}<Badge variant="secondary">Weekly</Badge>{/if}
				{#if r.past}<Badge variant="secondary">Past</Badge>{/if}
				<Button variant="outline" size="sm" onclick={() => openForm(r)}>Edit</Button>
				<form method="POST" action="?/remove" use:enhance={withToast()}>
					<input type="hidden" name="id" value={r.id} />
					<Button type="submit" variant="outline" size="sm">Remove</Button>
				</form>
			</div>
		{/each}
	</div>
{:else}
	<div class="rounded-xl border bg-card p-8 text-center text-sm text-muted-foreground shadow-xs">
		{data.manager && !data.personId ? 'Nobody has marked any unavailable time.' : 'No unavailable time marked.'} Add a holiday, an appointment or a regular day you cannot do, such as every Tuesday.
	</div>
{/if}

<Sheet.Root bind:open>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">{editing ? 'Change unavailable time' : 'Add unavailable time'}</Sheet.Title>
		<form method="POST" action={editing ? '?/update' : '?/add'} use:enhance={withToast({ onSuccess: () => (open = false) })} class="mt-4 grid gap-4">
			{#if editing}<input type="hidden" name="id" value={editing.id} />{/if}
			{#if data.manager}
				<div class="grid gap-2">
					<Label for="u-who">Person</Label>
					<NativeSelect id="u-who" name="userId" bind:value={userId} class="w-full">
						{#each data.people as p (p.id)}<option value={p.id}>{p.name}{p.id === data.user.id ? ' (you)' : ''}</option>{/each}
					</NativeSelect>
				</div>
			{/if}
			<fieldset class="grid gap-2">
				<legend class="mb-1 text-sm font-medium">How often</legend>
				<label class="flex items-center gap-2 text-sm"><input type="radio" name="repeat" value="none" bind:group={repeat} /> Once (a day, an afternoon or a holiday)</label>
				<label class="flex items-center gap-2 text-sm"><input type="radio" name="repeat" value="weekly" bind:group={repeat} /> Every week on the days I choose</label>
			</fieldset>
			{#if repeat === 'weekly'}
				<fieldset class="grid gap-2">
					<legend class="mb-1 text-sm font-medium">Days</legend>
					<div class="flex flex-wrap gap-1.5">
						{#each weekOrder as d (d)}
							<label class="flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm has-checked:border-primary has-checked:bg-primary/10">
								<input type="checkbox" name="weekdays" value={d} bind:group={weekdays} class="size-3.5" />
								{WEEKDAYS_SHORT[d]}
							</label>
						{/each}
					</div>
				</fieldset>
			{/if}
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-2"><Label for="u-from">{repeat === 'weekly' ? 'Starting' : 'First day'}</Label><DatePicker id="u-from" name="fromDay" bind:value={fromDay} required {...data.dates} /></div>
				<div class="grid gap-2">
					<Label for="u-to">{repeat === 'weekly' ? 'Until (optional)' : 'Last day (optional)'}</Label>
					<DatePicker id="u-to" name="toDay" bind:value={toDay} min={fromDay} {...data.dates} />
				</div>
			</div>
			<label class="flex items-center gap-3 text-sm"><Switch name="allDay" bind:checked={allDay} /> All day</label>
			{#if !allDay}
				<div class="grid grid-cols-2 gap-3">
					<div class="grid gap-2"><Label for="u-start">{repeat === 'none' && toDay && toDay !== fromDay ? 'From (first day)' : 'From'}</Label><Input id="u-start" name="start" type="time" bind:value={start} required /></div>
					<div class="grid gap-2"><Label for="u-end">{repeat === 'none' && toDay && toDay !== fromDay ? 'To (last day)' : 'To'}</Label><Input id="u-end" name="end" type="time" bind:value={end} required /></div>
				</div>
			{/if}
			<div class="grid gap-2">
				<Label for="u-reason">Reason (optional)</Label>
				<Input id="u-reason" name="reason" bind:value={reason} maxlength={300} placeholder="For example: holiday, or school pick up" />
				<p class="text-xs text-muted-foreground">Only {data.manager ? 'the person and' : 'you and'} roster managers can see the reason.</p>
			</div>
			<div class="flex justify-end gap-2 border-t pt-4">
				<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit">Save</Button>
			</div>
		</form>
	</Sheet.Content>
</Sheet.Root>
