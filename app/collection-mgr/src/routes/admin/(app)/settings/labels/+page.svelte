<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { CUSTOM_SHEET_ID } from '#lib/labels.ts';

	let { data } = $props();
	const l = $derived(data.labels);
	const customFields = [
		{ key: 'across', label: 'Labels across', step: '1' },
		{ key: 'down', label: 'Labels down', step: '1' },
		{ key: 'width', label: 'Label width (mm)', step: '0.01' },
		{ key: 'height', label: 'Label height (mm)', step: '0.01' },
		{ key: 'top', label: 'Top margin (mm)', step: '0.01', hint: 'Top of the page to the top of the first label' },
		{ key: 'left', label: 'Left margin (mm)', step: '0.01', hint: 'Left edge of the page to the first label' },
		{ key: 'hPitch', label: 'Across pitch (mm)', step: '0.01', hint: 'Left edge of one label to the left edge of the next' },
		{ key: 'vPitch', label: 'Down pitch (mm)', step: '0.01', hint: 'Top of one label to the top of the next' }
	] as const;
</script>

<PageHeader title="Labels" description="The label sheets staff can print object barcode labels on, and what each label shows." helpTopic="settings-labels" />

<form method="POST" action="?/save" use:enhance={withToast()} class="grid gap-4">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="font-semibold">Label sheets</h2>
			<p class="text-sm text-muted-foreground">Turn on the sheets you buy. Laser (L) and inkjet (J) codes with the same number share a layout.</p>
		</div>
		<ul class="grid gap-3 sm:grid-cols-2">
			{#each data.sheets as s (s.id)}
				<li>
					<label class="flex items-start gap-3 text-sm">
						<Switch name="sheet-{s.id}" checked={l.enabledSheets.includes(s.id)} class="mt-0.5" />
						<span><span class="font-medium">{s.codes}</span><br /><span class="text-muted-foreground">{s.name}, {s.page === 'Letter' ? 'US Letter' : 'A4'}</span></span>
					</label>
				</li>
			{/each}
		</ul>
		<div class="grid max-w-md gap-2">
			<Label for="defaultSheet">Default sheet</Label>
			<NativeSelect id="defaultSheet" name="defaultSheet" class="w-full" value={l.defaultSheet}>
				{#each data.sheets as s (s.id)}<option value={s.id}>{s.codes}: {s.name}</option>{/each}
				<option value={CUSTOM_SHEET_ID}>Your own sheet (below)</option>
			</NativeSelect>
			<p class="text-xs text-muted-foreground">Chosen when the Print labels page opens. Staff can pick another sheet there.</p>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="font-semibold">Your own sheet</h2>
			<p class="text-sm text-muted-foreground">For another brand or size. Copy the measurements from the packet or the maker's template. Leave the name blank to hide it.</p>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div class="grid gap-2">
				<Label for="custom-name">Name</Label>
				<Input id="custom-name" name="custom-name" value={l.custom.name} placeholder="For example: Herma 4677" maxlength={60} />
			</div>
			<div class="grid gap-2">
				<Label for="custom-page">Paper</Label>
				<NativeSelect id="custom-page" name="custom-page" class="w-full" value={l.custom.page}>
					<option value="A4">A4</option>
					<option value="Letter">US Letter</option>
				</NativeSelect>
			</div>
		</div>
		<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
			{#each customFields as f (f.key)}
				<div class="grid content-start gap-2">
					<Label for="custom-{f.key}">{f.label}</Label>
					<Input id="custom-{f.key}" name="custom-{f.key}" type="number" min={0} step={f.step} value={l.custom[f.key]} />
					{#if 'hint' in f}<p class="text-xs text-muted-foreground">{f.hint}</p>{/if}
				</div>
			{/each}
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="font-semibold">On each label</h2>
		<p class="text-sm text-muted-foreground">Every label has the object number as a barcode and in plain text. These are the starting choices; staff can change them for each print.</p>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="showTitle" checked={l.showTitle} class="mt-0.5" />
			<span><span class="font-medium">Object title</span><br /><span class="text-muted-foreground">Long titles are cut short to fit.</span></span>
		</label>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="showAccessionNumber" checked={l.showAccessionNumber} class="mt-0.5" />
			<span><span class="font-medium">Accession number</span><br /><span class="text-muted-foreground">Shown beside the object number once an object is accessioned.</span></span>
		</label>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="showQrCode" checked={l.showQrCode} class="mt-0.5" />
			<span
				><span class="font-medium">QR code</span><br /><span class="text-muted-foreground"
					>Links to the object's page on the public website, using the address in <a class="underline" href="/admin/settings/website">Settings, Website</a>. Left off labels under 18 mm high.</span
				></span
			>
		</label>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="showHazardIcon" checked={l.showHazardIcon} class="mt-0.5" />
			<span
				><span class="font-medium">Hazard icon</span><br /><span class="text-muted-foreground"
					>A yellow warning triangle on the left of the label when the object has any hazard (chosen when editing the object, under Handling). Recommended, so anyone picking it up is warned.</span
				></span
			>
		</label>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="font-semibold">Printer adjustment</h2>
			<p class="text-sm text-muted-foreground">If labels print slightly off the sheet, move everything by a few millimetres. Use minus numbers to move left or up.</p>
		</div>
		<div class="grid max-w-md gap-3 sm:grid-cols-2">
			<div class="grid gap-2">
				<Label for="nudgeX">Move right (mm)</Label>
				<Input id="nudgeX" name="nudgeX" type="number" min={-10} max={10} step="0.1" value={l.nudgeX} />
			</div>
			<div class="grid gap-2">
				<Label for="nudgeY">Move down (mm)</Label>
				<Input id="nudgeY" name="nudgeY" type="number" min={-10} max={10} step="0.1" value={l.nudgeY} />
			</div>
		</div>
	</section>

	<div class="flex justify-end"><Button type="submit">Save label settings</Button></div>
</form>
