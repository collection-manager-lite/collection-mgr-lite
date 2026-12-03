<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';

	let { status, decision = null }: { status: string; decision?: string | null } = $props();
</script>

{#if status === 'received'}
	<Badge variant="secondary">Received</Badge>
{:else if status === 'under_review' && decision === 'approved'}
	<Badge variant="success">Approved</Badge>
{:else if status === 'under_review' && decision === 'declined'}
	<Badge variant="destructive">Declined</Badge>
{:else if status === 'under_review'}
	<Badge variant="outline">Under review</Badge>
{:else if status === 'accessioned'}
	<Badge>Accessioned</Badge>
{:else if status === 'exited'}
	<Badge variant="outline">Exited</Badge>
{:else}
	<Badge variant="destructive">Deleted</Badge>
{/if}
