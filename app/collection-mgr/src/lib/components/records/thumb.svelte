<script lang="ts">
	import ImageIcon from '@lucide/svelte/icons/image';
	import { cn } from '#lib/utils.ts';

	let { mediaId, alt = '', size = 'thumb', class: className = '' }: { mediaId: number | null; alt?: string; size?: 'thumb' | 'medium' | 'large'; class?: string } =
		$props();
</script>

{#if mediaId}
	<img src="/admin/media/file/{mediaId}/{size}" {alt} loading="lazy" class={cn('rounded-md bg-muted object-cover', className)} />
{:else}
	<span class={cn('inline-flex items-center justify-center rounded-md bg-muted text-muted-foreground', className)} aria-label="No image">
		<ImageIcon class="size-4" />
	</span>
{/if}
