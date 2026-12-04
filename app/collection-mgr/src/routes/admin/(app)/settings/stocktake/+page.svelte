<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	let f = $state(structuredClone(data.stocktake));
	$effect(() => {
		f = structuredClone(data.stocktake);
	});
	let busy = $state(false);

	const switches: { key: 'includeSublocations' | 'partsWithWhole' | 'markMissing' | 'updateCondition' | 'beep' | 'vibrate'; label: string; hint: string; group: string }[] = [
		{ key: 'includeSublocations', group: 'Starting a stocktake', label: 'Include sub-locations by default', hint: 'Starting value of the Include sub-locations box when someone starts a stocktake. They can change it each time.' },
		{ key: 'partsWithWhole', group: 'Recording', label: 'Parts are found with their whole', hint: 'Scanning or ticking an assembly also marks its parts on the list as found. Turn off to check every part on its own.' },
		{ key: 'beep', group: 'Recording', label: 'Beep after each scan', hint: 'A short high beep when an object is found, a low one when something needs a look.' },
		{ key: 'vibrate', group: 'Recording', label: 'Vibrate after each scan', hint: 'On phones that can vibrate (most Android phones; iPhones do not allow it in a browser).' },
		{ key: 'markMissing', group: 'Finishing', label: 'Mark objects not found as Missing', hint: 'When a stocktake finishes, objects on the list that were not found get a Missing badge on their record. Off: they are only listed as missing in the report.' },
		{ key: 'updateCondition', group: 'Finishing', label: 'Update condition from the stocktake', hint: 'A condition picked and a note written while scanning become the object’s condition and condition notes, dated the day it was found, when the stocktake finishes.' }
	];
	const groups = ['Starting a stocktake', 'Recording', 'Phones working offline', 'Finishing'];
	const numbers: { key: 'phoneKeepDays' | 'waitingWarnHours' | 'clockWarnMinutes'; label: string; hint: string; max: number }[] = [
		{ key: 'waitingWarnHours', label: 'Warn about waiting scans after (hours)', max: 720, hint: 'The scan page warns when scans have waited on the phone this long without being sent, and the stocktake page shows that phone in red. 0 turns the warning off.' },
		{ key: 'clockWarnMinutes', label: 'Warn about a wrong phone clock after (minutes)', max: 1440, hint: 'Scans are corrected for a phone clock that is out, but the scan page asks the person to fix it when it is out by more than this. 0 turns the warning off.' },
		{ key: 'phoneKeepDays', label: 'Keep finished stocktakes on phones for (days)', max: 3650, hint: 'After a stocktake finishes or is cancelled, phones delete their copy of its list and sent scans after this many days. Scans not yet sent are never deleted. 0 keeps them.' }
	];
</script>

<PageHeader title="Stocktake" description="Starting values for stocktakes: sub-locations, parts, scanning feedback, and what happens when a stocktake finishes." helpTopic="settings-stocktake" />

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="grid gap-6">
	{#each groups as g (g)}
		<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
			<h2 class="text-lg font-semibold">{g}</h2>
			{#each switches.filter((s) => s.group === g) as s (s.key)}
				<div class="flex gap-4">
					<Switch id={s.key} name={s.key} bind:checked={f[s.key]} class="mt-0.5" />
					<div class="grid gap-1">
						<Label for={s.key}>{s.label}</Label>
						<p class="text-sm text-muted-foreground">{s.hint}</p>
					</div>
				</div>
			{/each}
			{#if g === 'Phones working offline'}
				<p class="text-sm text-muted-foreground">The phone scan page keeps working without a connection and sends scans when it is back. These settings control its warnings and how long phones keep old stocktakes.</p>
				{#each numbers as n (n.key)}
					<div class="grid gap-2 sm:max-w-md">
						<Label for={n.key}>{n.label}</Label>
						<Input id={n.key} name={n.key} type="number" min={0} max={n.max} bind:value={f[n.key]} required class="sm:max-w-32" />
						<p class="text-xs text-muted-foreground">{n.hint}</p>
					</div>
				{/each}
			{/if}
			{#if g === 'Recording'}
				<div class="grid gap-2 sm:max-w-xs">
					<Label for="refreshSeconds">Show everyone's progress every (seconds)</Label>
					<Input id="refreshSeconds" name="refreshSeconds" type="number" min={5} max={600} bind:value={f.refreshSeconds} required />
					<p class="text-xs text-muted-foreground">How often stocktake pages and phones fetch what other people have found. Shorter is more up to date; longer uses less data.</p>
				</div>
			{/if}
		</section>
	{/each}
	<p class="text-sm text-muted-foreground">Stocktake numbers (prefix and digits) are set in Settings, Defaults and numbering. Conditions come from the Condition pick list.</p>
	<div class="flex justify-end gap-2">
		<Button variant="outline" onclick={() => (f = structuredClone(data.stocktake))}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save stocktake settings</Button>
	</div>
</form>
