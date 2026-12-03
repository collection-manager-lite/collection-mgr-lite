<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';

	let { value, reason }: { value: 'public' | 'private' | 'restricted'; reason?: string | null } = $props();
</script>

{#if value === 'public'}
	<Badge variant="success">Public</Badge>
{:else if value === 'restricted'}
	<Badge variant="warning" title={reason ?? undefined}>Restricted</Badge>
{:else}
	<Badge variant="secondary">Private</Badge>
{/if}
