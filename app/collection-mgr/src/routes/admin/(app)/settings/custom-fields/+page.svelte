<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	const rows = [
		{ key: 'text1', kind: 'Text field 1' },
		{ key: 'text2', kind: 'Text field 2' },
		{ key: 'text3', kind: 'Text field 3' },
		{ key: 'date1', kind: 'Date field 1' },
		{ key: 'date2', kind: 'Date field 2' }
	] as const;
</script>

<PageHeader title="Custom fields" description="Three spare text fields and two spare date fields for things the core record does not cover." helpTopic="settings-custom-fields" />

<form method="POST" action="?/save" use:enhance={withToast()} class="grid gap-4">
	<p class="text-sm text-muted-foreground">A field only appears on object records once you give it a label. Clearing a label hides the field but keeps what was typed in it.</p>
	{#each rows as r (r.key)}
		{@const f = data.fields[r.key]}
		<section class="grid gap-3 rounded-xl border bg-card p-5 shadow-xs md:grid-cols-[1fr_1fr_auto] md:items-end">
			<div class="grid gap-2">
				<Label for="{r.key}-label">{r.kind}: label</Label>
				<Input id="{r.key}-label" name="{r.key}-label" value={f.label} placeholder={r.key.startsWith('date') ? 'For example: Date last exhibited' : 'For example: Local significance'} />
			</div>
			<div class="grid gap-2">
				<Label for="{r.key}-hint">Hint shown under the field</Label>
				<Input id="{r.key}-hint" name="{r.key}-hint" value={f.hint} />
			</div>
			<label class="flex items-center gap-2 pb-1.5 text-sm"><Switch name="{r.key}-web" checked={f.showOnWebsite} /> Show on website</label>
		</section>
	{/each}
	<div class="flex justify-end"><Button type="submit">Save custom fields</Button></div>
</form>
