<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import HazardIcon from '#lib/components/records/hazard-icon.svelte';
	import { withToast } from '#lib/forms.ts';
	import { goto } from '$app/navigation';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';

	let { data } = $props();
	const info = $derived(data.lists.find((l) => l.list === data.list)!);
	let addForm = $state<HTMLFormElement | null>(null);
	const quiet = withToast();
	const activeValues = $derived(data.values.filter((v) => v.active));
	const retired = $derived(data.values.filter((v) => !v.active));
</script>

<PageHeader title="Pick lists" description="The choices people pick from when recording objects. Retired values stay on old records." helpTopic="settings-pick-lists" />

<div class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div class="flex flex-wrap items-center gap-3">
		<NativeSelect value={data.list} onchange={(e) => goto(`?list=${e.currentTarget.value}`, { reset: false })} aria-label="Choose a list">
			{#each data.lists as l (l.list)}<option value={l.list}>{l.label}</option>{/each}
		</NativeSelect>
		<p class="text-sm text-muted-foreground">{info.hint}</p>
	</div>

	<ul class="divide-y rounded-lg border">
		{#each activeValues as v, i (v.id)}
			<li class="flex flex-wrap items-center gap-2 px-3 py-2">
				<form method="POST" action="?/move" use:enhance={quiet} class="flex">
					<input type="hidden" name="id" value={v.id} />
					<Button type="submit" name="direction" value="up" variant="ghost" size="icon" disabled={i === 0} aria-label="Move {v.label} up"><ChevronUp /></Button>
					<Button type="submit" name="direction" value="down" variant="ghost" size="icon" disabled={i === activeValues.length - 1} aria-label="Move {v.label} down"><ChevronDown /></Button>
				</form>
				{#if info.hasNote}
					<form method="POST" action="?/rename" use:enhance={quiet} class="grid min-w-48 flex-1 gap-2 sm:grid-cols-[minmax(10rem,1fr)_2fr_auto] sm:items-start">
						<input type="hidden" name="id" value={v.id} />
						<Input name="label" value={v.label} aria-label="Name of {v.label}" />
						<Textarea name="note" value={v.note ?? ''} rows={2} maxlength={data.noteMax} placeholder="{info.noteLabel} (optional)" aria-label="{info.noteLabel} for {v.label}" />
						<Button type="submit" variant="outline" size="sm">Save</Button>
					</form>
				{:else}
					<form method="POST" action="?/rename" use:enhance={quiet} class="flex min-w-48 flex-1 gap-2">
						<input type="hidden" name="id" value={v.id} />
						<Input name="label" value={v.label} aria-label="Name of {v.label}" />
						<Button type="submit" variant="outline" size="sm">Rename</Button>
					</form>
				{/if}
				<form method="POST" action="?/retire" use:enhance={quiet}>
					<input type="hidden" name="id" value={v.id} />
					<Button type="submit" variant="ghost" size="sm">Retire</Button>
				</form>
			</li>
		{:else}
			<li class="px-3 py-6 text-center text-sm text-muted-foreground">This list is empty. Add the first value below.</li>
		{/each}
	</ul>

	<form bind:this={addForm} method="POST" action="?/add" use:enhance={withToast({ onSuccess: () => addForm?.reset() })} class="flex flex-wrap items-start gap-2">
		<input type="hidden" name="list" value={data.list} />
		<Input name="label" required placeholder="New value" class="max-w-sm" aria-label="New value" />
		{#if info.hasNote}
			<Textarea name="note" rows={2} maxlength={data.noteMax} placeholder="{info.noteLabel} (optional)" class="max-w-xl min-w-64 flex-1" aria-label="{info.noteLabel} for the new value" />
		{/if}
		<Button type="submit">Add</Button>
	</form>
	{#if data.list === 'hazard'}
		<p class="flex items-start gap-2 text-sm text-muted-foreground">
			<HazardIcon class="mt-0.5 size-5 shrink-0" />
			<span>
				The handling note appears in the warning at the top of every object with that hazard, so keep it short and practical. Staff choose hazards when editing an object,
				under Handling. Hazards are never shown on the public website or in the open API.
			</span>
		</p>
	{/if}

	{#if retired.length}
		<div>
			<h2 class="mb-2 text-sm font-semibold">Retired</h2>
			<ul class="flex flex-wrap gap-2">
				{#each retired as v (v.id)}
					<li>
						<form method="POST" action="?/restore" use:enhance={quiet} class="flex items-center gap-1">
							<input type="hidden" name="id" value={v.id} />
							<Badge variant="outline">{v.label}</Badge>
							<Button type="submit" variant="ghost" size="sm">Restore</Button>
						</form>
					</li>
				{/each}
			</ul>
		</div>
	{/if}
</div>
