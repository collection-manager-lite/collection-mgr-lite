<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { enhance } from '$app/forms';
	import { HelpButton, PageHeader } from '#lib/components/help/index.ts';
	import Breadcrumb from '#lib/components/records/breadcrumb.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { gToDisplay, lengthUnit, mmToDisplay, weightUnit } from '#lib/units.ts';
	import UserFieldInputs from '#lib/components/user-fields/user-field-inputs.svelte';
	import { fieldsInSection } from '#lib/user-fields.ts';
	import HazardIcon from '#lib/components/records/hazard-icon.svelte';
	import { page } from '$app/state';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	const o = data.object;
	const u = $derived(data.display.units);
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let visibility = $state(o.visibility);
	// svelte-ignore state_referenced_locally
	let materials = $state<number[]>([...o.materialIds]);
	// svelte-ignore state_referenced_locally
	let hazards = $state<number[]>([...o.hazardIds]);
	const active = <T extends { active: boolean; id: number }>(list: T[], keep: (number | null)[] = []) => list.filter((x) => x.active || keep.includes(x.id));
	const uf = (section: string) => fieldsInSection(data.userFields, 'object', section);
	const hint = 'text-xs text-muted-foreground';
</script>

<Breadcrumb items={[{ href: '/admin', label: 'Dashboard' }, { href: `/admin/objects/${o.objectNumber}`, label: o.accessionNumber ?? o.objectNumber }, { label: 'Edit' }]} />
<PageHeader title="Edit {o.title}" description="Catalogue the object. Only the title is required; fill in what you know." helpTopic="object-edit" />

<form method="POST" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Core record</h2>
		<div class="grid gap-2">
			<Label for="title">Title</Label>
			<Input id="title" name="title" value={o.title} required />
			<p class={hint}>A short name that tells people what it is, for example "Tea set, floral transfer ware".</p>
		</div>
		<div class="grid gap-2">
			<Label for="description">Description</Label>
			<Textarea id="description" name="description" value={o.description ?? ''} rows={5} />
			<p class={hint}>What it is, what it looks like and why it matters. This can appear on the website when the object is Public.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="objectTypeId">Object type</Label>
				<NativeSelect class="w-full" id="objectTypeId" name="objectTypeId" value={o.objectTypeId ? String(o.objectTypeId) : ''}>
					<option value="">Not set</option>
					{#each active(data.lookups.object_type, [o.objectTypeId]) as t (t.id)}<option value={String(t.id)}>{t.label}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="maker">Maker</Label>
				<Input id="maker" name="maker" value={o.maker ?? ''} placeholder="Person, company or culture" />
			</div>
			<div class="grid gap-2">
				<Label for="dateMade">Date made</Label>
				<Input id="dateMade" name="dateMade" value={o.dateMade ?? ''} placeholder="For example: about 1920s" />
				<p class={hint}>Write it as you would say it. Add the years below so it can be sorted and searched.</p>
			</div>
			<div class="grid grid-cols-2 gap-2">
				<div class="grid gap-2">
					<Label for="dateMadeFrom">From year</Label>
					<Input id="dateMadeFrom" name="dateMadeFrom" type="number" value={o.dateMadeFrom ?? ''} placeholder="1920" />
				</div>
				<div class="grid gap-2">
					<Label for="dateMadeTo">To year</Label>
					<Input id="dateMadeTo" name="dateMadeTo" type="number" value={o.dateMadeTo ?? ''} placeholder="1929" />
				</div>
			</div>
		</div>
		<fieldset class="grid gap-2">
			<legend class="mb-1 text-sm font-medium">Materials</legend>
			<div class="flex flex-wrap gap-x-5 gap-y-2">
				{#each active(data.lookups.material, o.materialIds) as m (m.id)}
					<label class="flex items-center gap-2 text-sm">
						<Checkbox checked={materials.includes(m.id)} onCheckedChange={(v) => (materials = v ? [...materials, m.id] : materials.filter((x) => x !== m.id))} />
						{m.label}
					</label>
				{/each}
			</div>
			{#each materials as id (id)}<input type="hidden" name="materialIds" value={id} />{/each}
		</fieldset>
		<div class="grid gap-2">
			<Label for="subjectTags">Subject tags</Label>
			<Input id="subjectTags" name="subjectTags" value={o.subjectTags.join(', ')} list="tag-list" placeholder="For example: dairy farming, floods, schools" />
			<datalist id="tag-list">{#each data.tagSuggestions as t (t)}<option value={t}></option>{/each}</datalist>
			<p class={hint}>Separate tags with commas. Tags help people find related objects.</p>
		</div>
		<UserFieldInputs fields={uf('core')} values={o.userFields} dates={data.dates} />
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Size</h2>
		<div class="grid grid-cols-2 gap-4 md:grid-cols-4">
			<div class="grid gap-2"><Label for="height">Height ({lengthUnit(u)})</Label><Input id="height" name="height" inputmode="decimal" value={mmToDisplay(o.heightMm, u) ?? ''} /></div>
			<div class="grid gap-2"><Label for="width">Width ({lengthUnit(u)})</Label><Input id="width" name="width" inputmode="decimal" value={mmToDisplay(o.widthMm, u) ?? ''} /></div>
			<div class="grid gap-2"><Label for="depth">Depth ({lengthUnit(u)})</Label><Input id="depth" name="depth" inputmode="decimal" value={mmToDisplay(o.depthMm, u) ?? ''} /></div>
			<div class="grid gap-2"><Label for="weight">Weight ({weightUnit(u)})</Label><Input id="weight" name="weight" inputmode="decimal" value={gToDisplay(o.weightG, u) ?? ''} /></div>
		</div>
		<div class="grid gap-2">
			<Label for="dimensionsNote">Size notes</Label>
			<Input id="dimensionsNote" name="dimensionsNote" value={o.dimensionsNote ?? ''} placeholder="For example: diameter 120 mm; frame size given" />
		</div>
		<UserFieldInputs fields={uf('size')} values={o.userFields} dates={data.dates} />
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Condition</h2>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="conditionId">Condition</Label>
				<NativeSelect class="w-full" id="conditionId" name="conditionId" value={o.conditionId ? String(o.conditionId) : ''}>
					<option value="">Not checked</option>
					{#each active(data.lookups.condition, [o.conditionId]) as c (c.id)}<option value={String(c.id)}>{c.label}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="conditionDate">Checked on</Label>
				<DatePicker id="conditionDate" name="conditionDate" value={o.conditionDate ?? ''} {...data.dates} />
			</div>
		</div>
		<div class="grid gap-2">
			<Label for="conditionNote">Condition notes</Label>
			<Textarea id="conditionNote" name="conditionNote" value={o.conditionNote ?? ''} rows={2} placeholder="For example: small chip on rim, otherwise sound" />
		</div>
		<UserFieldInputs fields={uf('condition')} values={o.userFields} dates={data.dates} />
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div class="flex items-center justify-between gap-2">
			<h2 class="flex items-center gap-2 text-lg font-semibold">{#if hazards.length}<HazardIcon class="h-5 w-6" />{/if} Handling</h2>
			<HelpButton helpTopic="object-hazards" label="Help with hazards" class="size-7" />
		</div>
		<fieldset class="grid gap-2">
			<legend class="mb-1 text-sm font-medium">Hazards</legend>
			{#if active(data.lookups.hazard, o.hazardIds).length}
				<div class="grid gap-x-5 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
					{#each active(data.lookups.hazard, o.hazardIds) as h (h.id)}
						<label class="flex items-center gap-2 text-sm">
							<Checkbox checked={hazards.includes(h.id)} onCheckedChange={(v) => (hazards = v ? [...hazards, h.id] : hazards.filter((x) => x !== h.id))} />
							{h.label}{#if !h.active}<span class="text-muted-foreground">(retired)</span>{/if}
						</label>
					{/each}
				</div>
			{:else}
				<p class={hint}>
					There are no hazard types yet. {#if page.data.user?.role === 'admin'}Add them in <a class="underline" href="/admin/settings/pick-lists?list=hazard">Settings, Pick lists</a>.{:else}An Admin can add them in Settings, Pick lists.{/if}
				</p>
			{/if}
			{#each hazards as id (id)}<input type="hidden" name="hazardIds" value={id} />{/each}
			<p class={hint}>Tick anything that makes this object hazardous to handle. Every user sees a warning on the record, and its labels print with a hazard icon. Hazards are staff only.</p>
		</fieldset>
		<div class="grid gap-2">
			<Label for="hazardNote">Handling notes</Label>
			<Textarea id="hazardNote" name="hazardNote" value={o.hazardNote ?? ''} rows={2} placeholder="For example: radium paint on the dial; handle with gloves and keep handling short" />
			<p class={hint}>Shown in the warning with the hazards. Each hazard type's own handling note is shown too.</p>
		</div>
	</section>

	{#if uf('more').length}
		<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
			<h2 class="text-lg font-semibold">More fields</h2>
			<UserFieldInputs fields={uf('more')} values={o.userFields} dates={data.dates} />
		</section>
	{/if}

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Visibility</h2>
		<div class="grid gap-4 md:grid-cols-2">
			<div class="grid gap-2">
				<Label for="visibility">Who can see it</Label>
				<NativeSelect class="w-full" id="visibility" name="visibility" bind:value={visibility}>
					<option value="public">Public</option>
					<option value="private">Private (staff only)</option>
					<option value="restricted">Restricted (staff only, with a warning)</option>
				</NativeSelect>
				<p class={hint}>Public objects appear on the website and API only once those are switched on in Settings.</p>
			</div>
			{#if visibility === 'restricted'}
				<div class="grid gap-2">
					<Label for="restrictedReasonId">Reason</Label>
					<NativeSelect class="w-full" id="restrictedReasonId" name="restrictedReasonId" value={o.restrictedReasonId ? String(o.restrictedReasonId) : ''} required>
						<option value="">Choose a reason</option>
						{#each active(data.lookups.restricted_reason, [o.restrictedReasonId]) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
					</NativeSelect>
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="restrictedNote">Note for staff</Label>
					<Input id="restrictedNote" name="restrictedNote" value={o.restrictedNote ?? ''} placeholder="For example: consult the community before display" />
				</div>
			{/if}
		</div>
	</section>

	<!-- Opened when it holds a required user field, so the browser can point to it if it is empty. -->
	<details class="group rounded-xl border bg-card shadow-xs" open={[...uf('entry'), ...uf('notes')].some((f) => f.required) || undefined}>
		<summary class="cursor-pointer list-none px-5 py-4 text-lg font-semibold">More detail <span class="text-sm font-normal text-muted-foreground">(groups, parts, credit line, marks, entry and acquisition)</span></summary>
		<div class="grid gap-4 border-t p-5">
			<div class="grid gap-4 md:grid-cols-2">
				<div class="grid gap-2">
					<Label for="collectionGroupId">Collection group</Label>
					<NativeSelect class="w-full" id="collectionGroupId" name="collectionGroupId" value={o.collectionGroupId ? String(o.collectionGroupId) : ''}>
						<option value="">No group</option>
						{#each data.groups as g (g.id)}<option value={String(g.id)}>{g.name}</option>{/each}
					</NativeSelect>
				</div>
				<div class="grid gap-2">
					<Label for="partOf">Part of</Label>
					<Input id="partOf" name="partOf" value={data.parent?.objectNumber ?? ''} placeholder="Object or accession number of the whole" />
					<p class={hint}>For parts of a set, such as a cup from a tea set. Leave empty if it stands alone.</p>
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="creditLine">Credit line</Label>
					<Input id="creditLine" name="creditLine" value={o.creditLine ?? ''} placeholder="For example: Gift of the Kelly family, 2026" />
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="inscription">Inscriptions and marks</Label>
					<Textarea id="inscription" name="inscription" value={o.inscription ?? ''} rows={2} />
				</div>
				<div class="grid gap-2 md:col-span-2">
					<Label for="notes">Staff notes</Label>
					<Textarea id="notes" name="notes" value={o.notes ?? ''} rows={3} />
					<p class={hint}>Never shown publicly.</p>
				</div>
				{#if uf('notes').length}<div class="md:col-span-2"><UserFieldInputs fields={uf('notes')} values={o.userFields} dates={data.dates} /></div>{/if}
				<div class="grid gap-2">
					<Label for="entryReasonId">Entry reason</Label>
					<NativeSelect class="w-full" id="entryReasonId" name="entryReasonId" value={o.entryReasonId ? String(o.entryReasonId) : ''}>
						<option value="">Not recorded</option>
						{#each active(data.lookups.entry_reason, [o.entryReasonId]) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
					</NativeSelect>
				</div>
				<div class="grid gap-2">
					<Label for="entryNote">Entry notes</Label>
					<Input id="entryNote" name="entryNote" value={o.entryNote ?? ''} />
				</div>
				{#if o.status === 'accessioned'}
					<div class="grid gap-2">
						<Label for="acquisitionMethodId">Acquisition method</Label>
						<NativeSelect class="w-full" id="acquisitionMethodId" name="acquisitionMethodId" value={o.acquisitionMethodId ? String(o.acquisitionMethodId) : ''}>
							<option value="">Not recorded</option>
							{#each active(data.lookups.acquisition_method, [o.acquisitionMethodId]) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
						</NativeSelect>
					</div>
					<div class="grid gap-2">
						<Label for="acquisitionDate">Date acquired</Label>
						<DatePicker id="acquisitionDate" name="acquisitionDate" value={o.acquisitionDate ?? ''} {...data.dates} />
					</div>
					<div class="grid gap-2 md:col-span-2">
						<Label for="acquisitionNote">Approval note</Label>
						<Input id="acquisitionNote" name="acquisitionNote" value={o.acquisitionNote ?? ''} />
					</div>
					<label class="flex items-center gap-3 text-sm md:col-span-2">
						<Switch name="titleTransferred" checked={o.titleTransferred} /> Transfer of title confirmed
					</label>
				{/if}
				{#if uf('entry').length}<div class="md:col-span-2"><UserFieldInputs fields={uf('entry')} values={o.userFields} dates={data.dates} /></div>{/if}
			</div>
		</div>
	</details>

	<div class="sticky bottom-0 flex justify-end gap-2 border-t bg-background/95 py-3 backdrop-blur">
		<Button variant="ghost" href="/admin/objects/{o.objectNumber}">Cancel</Button>
		<Button type="submit" disabled={busy}>Save record</Button>
	</div>
</form>
