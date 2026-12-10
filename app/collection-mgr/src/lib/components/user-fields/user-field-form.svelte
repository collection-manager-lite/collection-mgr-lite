<script lang="ts">
	/**
	 * The form an Admin fills in to add or change a user field (Settings, User fields).
	 * The record type is fixed once a field exists, and the data type once records hold a value.
	 */
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { DEFAULT_USER_FIELD_SECTION, USER_FIELD_RECORDS, USER_FIELD_RECORD_LABELS, USER_FIELD_SECTIONS, USER_FIELD_TYPES, USER_FIELD_TYPE_INFO, type UserFieldDef, type UserFieldRecord, type UserFieldType } from '#lib/user-fields.ts';

	let { field = null, usage = 0, submitLabel }: { field?: UserFieldDef | null; usage?: number; submitLabel: string } = $props();
	// svelte-ignore state_referenced_locally
	let recordType = $state<UserFieldRecord>(field?.recordType ?? 'object');
	// svelte-ignore state_referenced_locally
	let section = $state(field?.section ?? DEFAULT_USER_FIELD_SECTION);
	// svelte-ignore state_referenced_locally
	let dataType = $state<UserFieldType>(field?.dataType ?? 'text');
	// svelte-ignore state_referenced_locally
	let restricted = $state(field?.restricted ?? false);
	let busy = $state(false);
	const sections = $derived(USER_FIELD_SECTIONS[recordType]);
	const typeLocked = $derived(!!field && usage > 0);
	const hint = 'text-xs text-muted-foreground';

	function changeRecord(r: UserFieldRecord) {
		recordType = r;
		if (!USER_FIELD_SECTIONS[r].some((s) => s.id === section)) section = DEFAULT_USER_FIELD_SECTION;
	}
</script>

<form method="POST" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">The field</h2>
		{#if field}
			<p class="text-sm text-muted-foreground">System id <span class="font-mono text-foreground">{field.code}</span>. It never changes, so CSV and JSON files and the open API keep working when you rename the field.</p>
		{/if}
		<div class="grid gap-2">
			<Label for="name">Name</Label>
			<Input id="name" name="name" value={field?.name ?? ''} required maxlength={60} placeholder="For example: Former owner" />
			<p class={hint}>Shown as the field's label on records, and used as its column heading in CSV files.</p>
		</div>
		<div class="grid gap-2">
			<Label for="description">Description</Label>
			<Textarea id="description" name="description" value={field?.description ?? ''} rows={2} maxlength={300} placeholder="For example: The person or family who owned it before it came to us" />
			<p class={hint}>Shown under the field on the edit form, so everyone fills it in the same way. Optional.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="dataType">Data type</Label>
				<NativeSelect class="w-full" id="dataType" name="dataType" bind:value={dataType} disabled={typeLocked}>
					{#each USER_FIELD_TYPES as t (t)}<option value={t}>{USER_FIELD_TYPE_INFO[t].label}</option>{/each}
				</NativeSelect>
				{#if typeLocked}<input type="hidden" name="dataType" value={dataType} />{/if}
				<p class={hint}>{typeLocked ? `Fixed, because ${usage} ${usage === 1 ? 'record holds' : 'records hold'} a value.` : USER_FIELD_TYPE_INFO[dataType].hint}</p>
			</div>
			{#if dataType !== 'boolean'}
				<label class="flex items-start gap-3 pt-7 text-sm">
					<Switch name="required" checked={field?.required ?? false} class="mt-0.5" />
					<span><span class="font-medium">Required</span><br /><span class="text-muted-foreground">Staff must fill it in before they can save the record's edit form. Imports are not held back.</span></span>
				</label>
			{/if}
		</div>
		{#if dataType === 'choice'}
			<div class="grid gap-2">
				<Label for="choices">Choices</Label>
				<Textarea id="choices" name="choices" value={field?.choices.join('\n') ?? ''} rows={5} required placeholder={'One choice per line, for example:\nGood\nFair\nPoor'} />
				<p class={hint}>One per line, in the order staff should see them. Records keep a choice you later remove.</p>
			</div>
		{/if}
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Where it shows</h2>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="recordType">Record</Label>
				<NativeSelect class="w-full" id="recordType" name="recordType" value={recordType} onchange={(e) => changeRecord(e.currentTarget.value as UserFieldRecord)} disabled={!!field}>
					{#each USER_FIELD_RECORDS as r (r)}<option value={r}>{USER_FIELD_RECORD_LABELS[r]}</option>{/each}
				</NativeSelect>
				{#if field}<input type="hidden" name="recordType" value={recordType} />{/if}
				<p class={hint}>{field ? 'Fixed once the field is added.' : 'The kind of record the field belongs to.'}</p>
			</div>
			<div class="grid gap-2">
				<Label for="section">Page section</Label>
				<NativeSelect class="w-full" id="section" name="section" bind:value={section}>
					{#each sections as s (s.id)}<option value={s.id}>{s.label}</option>{/each}
				</NativeSelect>
				<p class={hint}>{sections.find((s) => s.id === section)?.hint}</p>
			</div>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Who can see it</h2>
		<label class="flex items-start gap-3 text-sm">
			<Switch name="restricted" bind:checked={restricted} class="mt-0.5" />
			<span><span class="font-medium">Restricted (Admins only)</span><br /><span class="text-muted-foreground">Only Admins see and edit it, in the app and in exports. It never goes on the website or the open API.</span></span>
		</label>
		<label class="flex items-start gap-3 text-sm {restricted ? 'opacity-50' : ''}">
			<Switch name="showOnWebsite" checked={!restricted && (field?.showOnWebsite ?? false)} disabled={restricted} class="mt-0.5" />
			<span><span class="font-medium">Show on website</span><br /><span class="text-muted-foreground">Shown on Public records when the website is next published.</span></span>
		</label>
		<label class="flex items-start gap-3 text-sm {restricted ? 'opacity-50' : ''}">
			<Switch name="showInApi" checked={!restricted && (field?.showInApi ?? false)} disabled={restricted} class="mt-0.5" />
			<span><span class="font-medium">Show in the open API</span><br /><span class="text-muted-foreground">Included for Public records when the open API is switched on.</span></span>
		</label>
	</section>

	<div class="sticky bottom-0 flex justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
		<Button variant="ghost" href="/admin/settings/user-fields">Cancel</Button>
		<Button type="submit" disabled={busy}>{submitLabel}</Button>
	</div>
</form>
