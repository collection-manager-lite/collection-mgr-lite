<script lang="ts">
	// Organisation logo (light and dark versions) or initials when none is uploaded.
	let {
		brand,
		size = 40
	}: { brand: { orgName: string; initials: string; hasLogoLight: boolean; hasLogoDark: boolean; version: string }; size?: number } =
		$props();
</script>

{#if brand.hasLogoLight}
	<img
		src="/admin/branding/logo/light?v={brand.version}"
		alt="{brand.orgName} logo"
		class="rounded-md bg-white object-contain {brand.hasLogoDark ? 'dark:hidden' : ''}"
		style="height:{size}px;width:{size}px"
	/>
	{#if brand.hasLogoDark}
		<img
			src="/admin/branding/logo/dark?v={brand.version}"
			alt="{brand.orgName} logo"
			class="hidden rounded-md object-contain dark:block"
			style="height:{size}px;width:{size}px"
		/>
	{/if}
{:else}
	<span
		class="inline-flex shrink-0 items-center justify-center rounded-md bg-white font-bold text-[#1e4d5c]"
		style="height:{size}px;width:{size}px;font-size:{Math.round(size * 0.38)}px;color:var(--brand-header)"
		aria-hidden="true">{brand.initials}</span
	>
{/if}
