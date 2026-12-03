<script lang="ts">
	import { cn } from '#lib/utils.ts';
	let { class: className }: { class?: string } = $props();
</script>

<hr data-slot="separator" class={cn('my-4 border-border', className)} />
