<script lang="ts">
	/**
	 * Inputs for the user fields an Admin placed in one section of a record's
	 * edit form. Each input is named `uf:<code>` so userFieldsFromForm() in
	 * src/lib/user-fields.ts reads it back. Renders nothing when the section has no fields.
	 */
	import DatePicker, { type DatePickerSettings } from '#lib/components/date-picker.svelte';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import type { UserFieldDef, UserFieldValues } from '#lib/user-fields.ts';
	import Lock from '@lucide/svelte/icons/lock';

	let { fields, values, dates, columns = 2 }: { fields: UserFieldDef[]; values: UserFieldValues | null | undefined; dates: DatePickerSettings; columns?: 1 | 2 } = $props();
	const v = (code: string) => values?.[code];
	const str = (code: string) => (v(code) === undefined || v(code) === null ? '' : String(v(code)));
	// A choice that was later removed from the list still shows, so saving does not lose it.
	const choicesFor = (f: UserFieldDef) => (str(f.code) && !f.choices.includes(str(f.code)) ? [...f.choices, str(f.code)] : f.choices);
</script>

{#if fields.length}
	<div class="grid gap-4 {columns === 2 ? 'md:grid-cols-2' : ''}">
		{#each fields as f (f.code)}
			{@const id = `uf-${f.code}`}
			{@const name = `uf:${f.code}`}
			<div class="grid content-start gap-2 {f.dataType === 'longtext' && columns === 2 ? 'md:col-span-2' : ''}">
				{#if f.dataType === 'boolean'}
					<label class="flex items-center gap-2 text-sm font-medium {columns === 2 ? 'md:pt-6' : ''}">
						<Checkbox {name} checked={v(f.code) === true} />
						{f.name}
						{#if f.restricted}<Lock class="size-3.5 text-muted-foreground" aria-label="Admins only" />{/if}
					</label>
				{:else}
					<Label for={id} class="flex items-center gap-1.5">
						{f.name}{#if f.required}<span class="text-destructive" aria-hidden="true">*</span>{/if}
						{#if f.restricted}<Lock class="size-3.5 text-muted-foreground" aria-label="Admins only" />{/if}
					</Label>
					{#if f.dataType === 'longtext'}
						<Textarea {id} {name} value={str(f.code)} rows={4} required={f.required} maxlength={10000} />
					{:else if f.dataType === 'date'}
						<DatePicker {id} {name} value={str(f.code)} required={f.required} {...dates} />
					{:else if f.dataType === 'number'}
						<Input {id} {name} value={str(f.code)} inputmode="decimal" required={f.required} />
					{:else if f.dataType === 'choice'}
						<NativeSelect class="w-full" {id} {name} value={str(f.code)} required={f.required}>
							<option value="">Not set</option>
							{#each choicesFor(f) as c (c)}<option value={c}>{c}</option>{/each}
						</NativeSelect>
					{:else if f.dataType === 'link'}
						<Input {id} {name} type="url" value={str(f.code)} placeholder="https://" required={f.required} />
					{:else}
						<Input {id} {name} value={str(f.code)} required={f.required} maxlength={500} />
					{/if}
				{/if}
				{#if f.description}<p class="text-xs text-muted-foreground">{f.description}</p>{/if}
			</div>
		{/each}
	</div>
{/if}
