<script lang="ts" module>
	import { type VariantProps, tv } from 'tailwind-variants';

	export const alertVariants = tv({
		base: 'relative flex w-full items-start gap-2.5 rounded-lg px-4 py-3 text-sm [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0',
		variants: {
			variant: {
				default: 'bg-muted text-foreground',
				success: 'bg-success-bg text-success',
				warning: 'bg-warning-bg text-warning',
				destructive: 'border border-destructive/40 bg-destructive/10 text-destructive'
			}
		},
		defaultVariants: { variant: 'default' }
	});
	export type AlertVariant = VariantProps<typeof alertVariants>['variant'];
</script>

<script lang="ts">
	import { cn, type WithElementRef } from '#lib/utils.ts';
	import type { HTMLAttributes } from 'svelte/elements';

	let {
		ref = $bindable(null),
		class: className,
		variant = 'default',
		children,
		...restProps
	}: WithElementRef<HTMLAttributes<HTMLDivElement>> & { variant?: AlertVariant } = $props();
</script>

<div bind:this={ref} data-slot="alert" class={cn(alertVariants({ variant }), className)} {...restProps}>
	{@render children?.()}
</div>
