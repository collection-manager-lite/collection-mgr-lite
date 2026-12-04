<script lang="ts">
	import { avatarUrl, initialsOf } from '#lib/avatar.ts';
	import { cn } from '#lib/utils.ts';

	type U = { id: string; firstName: string; lastName: string; image?: string | null };
	/** A round profile picture, or the person's initials when they have none. */
	let { user, src = undefined, class: className = '' }: { user: U; src?: string | null; class?: string } = $props();

	const url = $derived(src === undefined ? avatarUrl(user) : src);
	let failed = $state(false);
	$effect(() => {
		void url;
		failed = false;
	});
</script>

<span class={cn('inline-flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-sm font-semibold select-none', className)}>
	{#if url && !failed}
		<img src={url} alt="" class="size-full object-cover" onerror={() => (failed = true)} />
	{:else}
		<span aria-hidden="true">{initialsOf(user)}</span>
	{/if}
</span>
