<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';

	let { status }: { status: string } = $props();
</script>

{#if status === 'open'}
	<Badge variant="warning">In progress</Badge>
{:else if status === 'finished'}
	<Badge variant="success">Finished</Badge>
{:else}
	<Badge variant="outline">Cancelled</Badge>
{/if}
