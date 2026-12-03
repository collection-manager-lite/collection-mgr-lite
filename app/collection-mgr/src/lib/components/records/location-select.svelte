<script lang="ts">
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';

	type Option = { id: number; code: string; name: string; depth: number };
	let {
		locations,
		value = $bindable(''),
		name = 'locationId',
		id = 'locationId',
		placeholder = null,
		required = false,
		class: className = 'w-full',
		onchange
	}: {
		onchange?: (e: Event & { currentTarget: HTMLSelectElement }) => void;
		locations: Option[];
		value?: string;
		name?: string;
		id?: string;
		placeholder?: string | null;
		required?: boolean;
		class?: string;
	} = $props();
</script>

<!-- Locations are shown as an indented tree with their codes. Only Admins can add locations, in Locations. -->
<NativeSelect class={className} {id} {name} bind:value {required} {onchange} aria-label={placeholder ?? 'Location'}>
	{#if placeholder !== null}<option value="">{placeholder}</option>{/if}
	{#each locations as l (l.id)}
		<option value={String(l.id)}>{'  '.repeat(l.depth)}{l.name} ({l.code})</option>
	{/each}
</NativeSelect>
