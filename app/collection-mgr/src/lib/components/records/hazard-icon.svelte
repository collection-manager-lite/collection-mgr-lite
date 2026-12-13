<!--
	The hazard warning sign (yellow triangle, black exclamation mark) as an inline icon.
	Size it with a class, for example class="size-5". See #lib/hazard-icon.ts.
-->
<script lang="ts">
	import { hazardIconSvg } from '#lib/hazard-icon.ts';

	let { label = '', class: className = 'size-4' }: { label?: string; class?: string } = $props();
</script>

<span class={['inline-block', className]}>{@html hazardIconSvg(label)}</span>
