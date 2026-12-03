<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import * as Tabs from '#lib/components/ui/tabs/index.ts';

	/** Tabs whose value lives in the address (?param=value), so lists can be filtered on the server. */
	let { param = 'tab', value, items }: { param?: string; value: string; items: { value: string; label: string }[] } = $props();

	function change(v: string) {
		const u = new URL(page.url.href);
		u.searchParams.set(param, v);
		u.searchParams.delete('page');
		goto(u.pathname + u.search, { reset: false });
	}
</script>

<Tabs.Root {value} onValueChange={change}>
	<!-- On narrow screens the tabs scroll sideways instead of wrapping over the page. -->
	<Tabs.List variant="line" class="max-w-full justify-start overflow-x-auto overflow-y-hidden">
		{#each items as item (item.value)}
			<Tabs.Trigger value={item.value} class="flex-none">{item.label}</Tabs.Trigger>
		{/each}
	</Tabs.List>
</Tabs.Root>
