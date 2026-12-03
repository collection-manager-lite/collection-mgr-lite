<script lang="ts">
	let { items }: { items: { href?: string; label: string }[] } = $props();
</script>

<nav aria-label="Breadcrumb" class="mb-1 flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
	{#each items as item, i (i)}
		{#if i > 0}<span aria-hidden="true">/</span>{/if}
		{#if item.href}<a href={item.href} class="hover:text-foreground hover:underline">{item.label}</a>{:else}<span>{item.label}</span>{/if}
	{/each}
</nav>
