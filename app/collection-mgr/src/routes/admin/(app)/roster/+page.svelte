<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import DatePicker from '#lib/components/date-picker.svelte';
	import { PageHeader } from '#lib/components/help/index.ts';
	import AgendaList from '#lib/components/roster/agenda-list.svelte';
	import EntrySheet from '#lib/components/roster/entry-sheet.svelte';
	import MonthGrid from '#lib/components/roster/month-grid.svelte';
	import TimeGrid from '#lib/components/roster/time-grid.svelte';
	import type { RosterEntry } from '#lib/components/roster/types.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { eachDay, type RosterView } from '#lib/roster.ts';
	import { cn } from '#lib/utils.ts';
	import CalendarOff from '@lucide/svelte/icons/calendar-off';
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Download from '@lucide/svelte/icons/download';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();

	const views: { value: RosterView; label: string }[] = [
		{ value: 'month', label: 'Month' },
		{ value: 'week', label: 'Week' },
		{ value: 'day', label: 'Day' },
		{ value: 'agenda', label: 'Agenda' }
	];

	/** The address with some filters changed, keeping the rest. */
	function href(change: Record<string, string | null>) {
		const u = new URL(page.url.href);
		for (const [k, v] of Object.entries(change)) {
			if (v === null || v === '') u.searchParams.delete(k);
			else u.searchParams.set(k, v);
		}
		return u.pathname + u.search;
	}
	const go = (change: Record<string, string | null>) => goto(href(change));

	let sheetOpen = $state(false);
	let current = $state<RosterEntry | null>(null);
	let start = $state<{ day: string; time: string | null }>({ day: '', time: null });
	function openEntry(e: RosterEntry) {
		current = e;
		sheetOpen = true;
	}
	function add(day?: string, time?: string) {
		current = null;
		start = { day: day ?? (data.day < data.today ? data.today : data.day), time: time ?? null };
		sheetOpen = true;
	}

	let hoursOpen = $state(false);
	let hoursFrom = $state('');
	let hoursTo = $state('');
	$effect(() => {
		if (hoursOpen) {
			hoursFrom = `${data.today.slice(0, 7)}-01`;
			hoursTo = data.today;
		}
	});
	const filtered = $derived(data.show !== 'everyone' || !!data.dutyId || !!data.personId);
</script>

<PageHeader
	title="Roster"
	description={data.manager ? 'Who is on which duty and when. Press a duty to change it, or an empty time to add one.' : 'Who is on which duty and when. Press a duty to see who else is on.'}
	helpTopic="roster"
>
	{#snippet actions()}
		<Button variant="outline" href="/admin/roster/unavailable"><CalendarOff /> Unavailable</Button>
		{#if data.manager}
			<Button variant="outline" onclick={() => (hoursOpen = true)}><Download /> Hours</Button>
			<Button onclick={() => add()} disabled={!data.duties.length}><Plus /> Add to roster</Button>
		{/if}
	{/snippet}
</PageHeader>

<div class="mb-4 flex flex-wrap items-center gap-2">
	<div class="inline-flex rounded-lg border bg-card p-0.5" role="group" aria-label="View">
		{#each views as v (v.value)}
			<a
				href={href({ view: v.value })}
				aria-current={data.view === v.value ? 'page' : undefined}
				class={cn('rounded-md px-3 py-1.5 text-sm', data.view === v.value ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}>{v.label}</a
			>
		{/each}
	</div>
	<div class="flex items-center gap-1">
		<Button variant="outline" size="icon" href={href({ date: data.prev })} aria-label="Previous"><ChevronLeft /></Button>
		<Button variant="outline" href={href({ date: null })}>Today</Button>
		<Button variant="outline" size="icon" href={href({ date: data.next })} aria-label="Next"><ChevronRight /></Button>
	</div>
	<h2 class="text-lg font-semibold">{data.title}</h2>
</div>

<div class="mb-4 flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3 shadow-xs">
	<div class="grid min-w-0 flex-1 gap-1 sm:flex-none">
		<Label for="f-show" class="text-xs text-muted-foreground">Show</Label>
		<NativeSelect id="f-show" value={data.show} onchange={(e) => go({ show: e.currentTarget.value === 'everyone' ? null : e.currentTarget.value })} class="w-full sm:w-56">
			<option value="everyone">Everyone</option>
			<option value="mine">My duties only</option>
			<option value="with-me">My duties and who is with me</option>
		</NativeSelect>
	</div>
	<div class="grid min-w-0 flex-1 gap-1 sm:flex-none">
		<Label for="f-duty" class="text-xs text-muted-foreground">Duty</Label>
		<NativeSelect id="f-duty" value={data.dutyId ? String(data.dutyId) : ''} onchange={(e) => go({ duty: e.currentTarget.value || null })} class="w-full sm:w-44">
			<option value="">All duties</option>
			{#each data.duties as d (d.id)}<option value={String(d.id)}>{d.name}</option>{/each}
		</NativeSelect>
	</div>
	{#if data.manager}
		<div class="grid gap-1">
			<Label for="f-person" class="text-xs text-muted-foreground">Person</Label>
			<NativeSelect id="f-person" value={data.personId ?? ''} onchange={(e) => go({ person: e.currentTarget.value || null })} class="w-48">
				<option value="">Everyone</option>
				{#each data.people as p (p.id)}<option value={p.id}>{p.name}</option>{/each}
			</NativeSelect>
		</div>
	{/if}
	{#if filtered}<Button variant="ghost" href={href({ show: null, duty: null, person: null })}>Clear filters</Button>{/if}
	<p class="w-full text-xs text-muted-foreground sm:ml-auto sm:w-auto">
		{data.entries.length} {data.entries.length === 1 ? 'duty' : 'duties'} shown{#if data.entries.some((e) => e.unavailable || e.doubleBooked)}, {data.entries.filter((e) => e.unavailable || e.doubleBooked).length} with a warning{/if}
	</p>
</div>

{#if !data.duties.length}
	<p class="mb-4 rounded-lg bg-muted p-3 text-sm">There are no duties yet. An Admin adds them in <a href="/admin/settings/roster" class="underline">Settings, Roster</a>.</p>
{/if}

{#if data.view === 'month'}
	<MonthGrid from={data.from} to={data.to} month={data.day.slice(0, 7)} entries={data.entries} blocks={data.blocks} today={data.today} manager={data.manager} onentry={openEntry} onadd={(d) => add(d)} />
{:else if data.view === 'agenda'}
	<AgendaList entries={data.entries} blocks={data.blocks} today={data.today} onentry={openEntry} />
{:else}
	<TimeGrid
		days={eachDay(data.from, data.to)}
		entries={data.entries}
		blocks={data.blocks}
		today={data.today}
		startHour={data.dayStartHour}
		endHour={data.dayEndHour}
		manager={data.manager}
		onentry={openEntry}
		onadd={add}
	/>
{/if}
{#if data.view !== 'agenda' && !data.entries.length}
	<p class="mt-3 text-center text-sm text-muted-foreground">
		{filtered ? 'No duties match these filters.' : data.manager ? 'Nothing on the roster here yet. Press Add to roster, or an empty time, to add a duty.' : 'Nothing on the roster here yet.'}
	</p>
{/if}

<EntrySheet bind:open={sheetOpen} entry={current} {start} people={data.people} duties={data.duties} dates={data.dates} manager={data.manager} others={data.entries} />

<Dialog.Root bind:open={hoursOpen}>
	<Dialog.Content class="sm:max-w-md">
		<Dialog.Header>
			<Dialog.Title>Download hours</Dialog.Title>
			<Dialog.Description>A spreadsheet (CSV) of the hours each person was rostered for, by duty, for volunteer recognition or grant reports. Cancelled duties are left out.</Dialog.Description>
		</Dialog.Header>
		<form method="GET" action="/admin/roster/hours" class="grid gap-4" onsubmit={() => (hoursOpen = false)}>
			<div class="grid grid-cols-2 gap-3">
				<div class="grid gap-2"><Label for="h-from">From</Label><DatePicker id="h-from" name="from" bind:value={hoursFrom} required {...data.dates} /></div>
				<div class="grid gap-2"><Label for="h-to">To</Label><DatePicker id="h-to" name="to" bind:value={hoursTo} min={hoursFrom} required {...data.dates} /></div>
			</div>
			<Dialog.Footer><Button type="submit"><Download /> Download CSV</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
