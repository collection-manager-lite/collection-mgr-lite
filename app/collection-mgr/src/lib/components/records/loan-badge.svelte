<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';

	/** On loan (lent out, away now) or Borrowed (on a loan in), linking to the loan when its id is known. */
	let { direction, number, href = null }: { direction: 'out' | 'in' | null; number: string | null; href?: string | null } = $props();
	const label = $derived(direction === 'out' ? 'On loan' : 'Borrowed');
</script>

{#if direction && number}
	{#if href}
		<a {href} title="{label}: {number}"><Badge variant={direction === 'out' ? 'warning' : 'secondary'}>{label}</Badge></a>
	{:else}
		<Badge variant={direction === 'out' ? 'warning' : 'secondary'} title="{label}: {number}">{label}</Badge>
	{/if}
{/if}
