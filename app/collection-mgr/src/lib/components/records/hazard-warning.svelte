<!--
	"Warning: Hazardous object" box for the top of an object record. Shown to every role that can
	open the record whenever the object has one or more hazards (the Team, 13 December 2026).
	Lists each hazard with its handling note from Settings, Pick lists, then the object's own note.
-->
<script lang="ts">
	import HazardIcon from './hazard-icon.svelte';
	import { HelpButton } from '#lib/components/help/index.ts';

	let { hazards, note = null, class: className = '' }: { hazards: { id: number; label: string; note: string | null }[]; note?: string | null; class?: string } = $props();
</script>

<div role="alert" aria-labelledby="hazard-warning-title" class={['hazard-warning grid grid-cols-[auto_1fr_auto] gap-x-3 rounded-lg border-2 border-black bg-[#FFF4BF] p-3 text-sm text-black', className]}>
	<HazardIcon class="h-8 w-9" />
	<div class="grid gap-1.5">
		<p id="hazard-warning-title" class="text-base font-bold">Warning: Hazardous object</p>
		<ul class="grid gap-1">
			{#each hazards as h (h.id)}
				<li><strong>{h.label}.</strong> {h.note ?? ''}</li>
			{/each}
		</ul>
		{#if note}<p class="whitespace-pre-line"><strong>Handling notes:</strong> {note}</p>{/if}
	</div>
	<HelpButton helpTopic="object-hazards" label="Help with hazards" class="size-7 border-black/40 bg-white/70 text-black print:hidden" />
</div>

<style>
	@media print {
		.hazard-warning {
			-webkit-print-color-adjust: exact;
			print-color-adjust: exact;
		}
	}
</style>
