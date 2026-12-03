<script lang="ts">
	// First visit intro: shown until dismissed. "Show intro tips again" in Settings,
	// Features and the Help Centre clears all dismissals. Stored per browser.
	import { browser } from '$app/env';
	import Info from '@lucide/svelte/icons/info';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';

	let { id, children }: { id: string; children: Snippet } = $props();
	const key = $derived(`cml-intro-${id}`);
	let dismissed = $state(true);

	$effect(() => {
		if (!browser) return;
		try {
			dismissed = localStorage.getItem(key) === '1';
		} catch {
			dismissed = false;
		}
	});

	function dismiss() {
		dismissed = true;
		try {
			localStorage.setItem(key, '1');
		} catch {
			/* private mode: dismiss for this visit only */
		}
	}
</script>

{#if !dismissed}
	<div class="mb-5 flex items-start gap-3 rounded-lg border border-primary/20 bg-accent px-4 py-3 text-sm text-accent-foreground">
		<Info class="mt-0.5 size-4 shrink-0" />
		<div class="flex-1">{@render children()}</div>
		<button class="rounded p-0.5 opacity-70 hover:opacity-100" onclick={dismiss} aria-label="Dismiss intro">
			<X class="size-4" />
		</button>
	</div>
{/if}
