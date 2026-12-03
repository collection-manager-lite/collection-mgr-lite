<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils.ts';
	import type { HTMLAttributes } from 'svelte/elements';

	let { ref = $bindable(null), class: className, children, ...restProps }: WithElementRef<HTMLAttributes<HTMLElement>> = $props();
</script>

<h2 bind:this={ref} data-slot="card-title" class={cn('text-lg leading-tight font-semibold', className)} {...restProps}>
	{@render children?.()}
</h2>
