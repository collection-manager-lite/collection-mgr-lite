<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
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
				<form method="POST" action="?/rename" use:enhance={quiet} class="flex min-w-48 flex-1 gap-2">
					<input type="hidden" name="id" value={v.id} />
					<Input name="label" value={v.label} aria-label="Name of {v.label}" />
					<Button type="submit" variant="outline" size="sm">Rename</Button>
				</form>
				<form method="POST" action="?/retire" use:enhance={quiet}>
					<input type="hidden" name="id" value={v.id} />
					<Button type="submit" variant="ghost" size="sm">Retire</Button>
				</form>
			</li>
		{:else}
			<li class="px-3 py-6 text-center text-sm text-muted-foreground">This list is empty. Add the first value below.</li>
		{/each}
	</ul>

	<form bind:this={addForm} method="POST" action="?/add" use:enhance={withToast({ onSuccess: () => addForm?.reset() })} class="flex flex-wrap gap-2">
		<input type="hidden" name="list" value={data.list} />
		<Input name="label" required placeholder="New value" class="max-w-sm" aria-label="New value" />
		<Button type="submit">Add</Button>
	</form>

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
