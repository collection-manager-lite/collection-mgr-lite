<script lang="ts" generics="T">
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Popover from '#lib/components/ui/popover/index.ts';
	import { cn } from '#lib/utils.ts';
	import Funnel from '@lucide/svelte/icons/funnel';
	import type { DataColumn } from './types.ts';

	let {
		column,
		value,
		onchange,
		debounce = 300,
		showLabel = false
	}: { column: DataColumn<T>; value: string; onchange: (v: string) => void; debounce?: number; showLabel?: boolean } = $props();

	let open = $state(false);
	// svelte-ignore state_referenced_locally
	let draft = $state(value);
	let timer: ReturnType<typeof setTimeout> | undefined;

	// Follow changes made elsewhere (a removed chip, Reset view) while the box is closed.
	$effect(() => {
		if (!open) draft = value;
	});

	function typed(v: string) {
		draft = v;
		clearTimeout(timer);
		timer = setTimeout(() => onchange(v.trim()), debounce);
	}
	function applyNow() {
		clearTimeout(timer);
		onchange(draft.trim());
		open = false;
	}
	function clear() {
		clearTimeout(timer);
		draft = '';
		onchange('');
		open = false;
	}
	const label = $derived(column.header.toLowerCase());
</script>

<Popover.Root bind:open>
	<Popover.Trigger
		class={cn(
			'inline-flex shrink-0 items-center justify-center gap-1 rounded-md hover:bg-muted hover:text-foreground',
			showLabel ? 'h-8 border px-2.5 text-sm' : 'size-6',
			value ? 'text-primary' : showLabel ? 'text-foreground' : 'text-muted-foreground/70'
		)}
		aria-label={value ? `Filter ${label} (filtered)` : `Filter ${label}`}
		title={value ? `Filtered by ${label}` : `Filter ${label}`}
	>
		<Funnel class={cn('size-3.5', value && 'fill-current')} />
		{#if showLabel}{column.header}{/if}
	</Popover.Trigger>
	<Popover.Content class="w-64" align="start">
		<p class="text-xs font-medium text-muted-foreground">Filter by {label}</p>
		{#if column.filter === 'select'}
			<NativeSelect class="w-full" {value} onchange={(e) => onchange(e.currentTarget.value)} aria-label="Filter by {label}">
				<option value="">Any</option>
				{#each column.options ?? [] as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
			</NativeSelect>
		{:else}
			<Input
				type="search"
				value={draft}
				oninput={(e) => typed(e.currentTarget.value)}
				onkeydown={(e) => e.key === 'Enter' && (e.preventDefault(), applyNow())}
				placeholder="Contains"
				aria-label="Filter by {label}"
			/>
		{/if}
		{#if value}
			<Button variant="ghost" size="sm" class="self-start" onclick={clear}>Clear filter</Button>
		{/if}
	</Popover.Content>
</Popover.Root>
