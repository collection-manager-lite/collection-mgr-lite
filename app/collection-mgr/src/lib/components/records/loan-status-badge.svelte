<script lang="ts">
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { loanStatusText } from '#lib/loans.ts';

	let { direction, status }: { direction: 'out' | 'in'; status: string } = $props();
	const variant = $derived(
		status === 'active' ? 'default' : status === 'agreed' ? 'success' : status === 'requested' ? 'outline' : status === 'cancelled' ? 'destructive' : 'secondary'
	);
</script>

<Badge {variant}>{loanStatusText(direction, status)}</Badge>
