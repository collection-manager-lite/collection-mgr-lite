<script lang="ts">
	import CollapsibleCard from '#lib/components/records/collapsible-card.svelte';
	import Thumb from '#lib/components/records/thumb.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { code128Svg } from '#lib/barcode.ts';
	import { qrSvg } from '#lib/qr.ts';
	import Printer from '@lucide/svelte/icons/printer';
	import { formatDay } from '#lib/format.ts';
	import { describeSize } from '#lib/units.ts';
	import type { RecordData } from './types.ts';
	import UserFieldValues from '#lib/components/user-fields/user-field-values.svelte';
	import { fieldsInSection } from '#lib/user-fields.ts';
	import HazardIcon from '#lib/components/records/hazard-icon.svelte';

	let { data }: { data: RecordData } = $props();
	const o = $derived(data.object);
	const lookup = (list: keyof RecordData['lookups'], id: number | null) => (id ? (data.lookups[list].find((x) => x.id === id)?.label ?? '') : '');
	const materials = $derived(o.materialIds.map((id) => lookup('material', id)).filter(Boolean));
	const hazards = $derived(data.lookups.hazard.filter((h) => o.hazardIds.includes(h.id)).map((h) => h.label));
	const size = $derived(describeSize(o, data.display.units));
	const barcode = $derived(code128Svg(o.objectNumber, { label: `Barcode for object number ${o.objectNumber}` }));
	const qr = $derived(qrSvg(data.web.url, { label: `QR code linking to ${data.web.url}` }));
	const webNote = $derived(
		!data.web.websiteOn
			? 'The public website is turned off, so this link will not open yet.'
			: !data.web.passesRule
				? 'Not on the website: only accessioned, Public objects are published, so this link will not open yet.'
				: null
	);
	const primary = $derived(data.media.find((m) => m.isPrimary && m.active));
	const df = $derived(data.display.dateFormat);
	const made = $derived(
		[o.dateMade, (o.dateMadeFrom || o.dateMadeTo) && !(o.dateMadeFrom === o.dateMadeTo && o.dateMade === String(o.dateMadeFrom)) ? `(${o.dateMadeFrom ?? '?'} to ${o.dateMadeTo ?? '?'})` : ''].filter(Boolean).join(' ')
	);
	// Active user fields by section (retired ones are loaded for the History tab only).
	const uf = (section: string) => fieldsInSection(data.userFields.filter((f) => f.active), 'object', section);
</script>

{#snippet field(label: string, value: string | null | undefined, wide = false)}
	<div class={wide ? 'sm:col-span-2' : ''}>
		<dt class="text-xs font-medium text-muted-foreground">{label}</dt>
		<dd class="mt-0.5 text-sm whitespace-pre-line {value ? '' : 'text-muted-foreground'}">{value || 'Not recorded'}</dd>
	</div>
{/snippet}

<div class="grid gap-6 lg:grid-cols-[1fr_18rem]">
	<div class="grid gap-6">
		<CollapsibleCard id="object.core" title="Core record">
			<dl class="grid gap-4 sm:grid-cols-2">
				{@render field('Description', o.description, true)}
				{@render field('Object type', lookup('object_type', o.objectTypeId))}
				{@render field('Materials', materials.join(', '))}
				{@render field('Maker', o.maker)}
				{@render field('Date made', made)}
				{@render field('Size', size + (o.dimensionsNote ? (size ? ', ' : '') + o.dimensionsNote : ''))}
				{@render field('Credit line', o.creditLine)}
				<div class="sm:col-span-2">
					<dt class="text-xs font-medium text-muted-foreground">Subject tags</dt>
					<dd class="mt-1 flex flex-wrap gap-1">
						{#each o.subjectTags as t (t)}<Badge variant="secondary">{t}</Badge>{:else}<span class="text-sm text-muted-foreground">None</span>{/each}
					</dd>
				</div>
				{@render field('Inscriptions and marks', o.inscription, true)}
				<UserFieldValues fields={[...uf('core'), ...uf('size')]} values={o.userFields} dateFormat={df} />
			</dl>
		</CollapsibleCard>

		<CollapsibleCard id="object.condition" title="Condition">
			<dl class="grid gap-4 sm:grid-cols-2">
				{@render field('Condition', lookup('condition', o.conditionId))}
				{@render field('Checked on', formatDay(o.conditionDate, df))}
				{@render field('Condition notes', o.conditionNote, true)}
				<UserFieldValues fields={uf('condition')} values={o.userFields} dateFormat={df} />
			</dl>
		</CollapsibleCard>

		<CollapsibleCard id="object.handling" title="Handling">
			<dl class="grid gap-4 sm:grid-cols-2">
				<div>
					<dt class="text-xs font-medium text-muted-foreground">Hazards</dt>
					<dd class="mt-0.5 flex items-center gap-1.5 text-sm {hazards.length ? '' : 'text-muted-foreground'}">
						{#if hazards.length}<HazardIcon class="h-4 w-[1.1rem] shrink-0" />{hazards.join(', ')}{:else}None recorded{/if}
					</dd>
				</div>
				{@render field('Handling notes', o.hazardNote, true)}
			</dl>
		</CollapsibleCard>

		{#if uf('more').length}
			<CollapsibleCard id="object.custom" title="More fields">
				<dl class="grid gap-4 sm:grid-cols-2">
					<UserFieldValues fields={uf('more')} values={o.userFields} dateFormat={df} />
				</dl>
			</CollapsibleCard>
		{/if}

		<CollapsibleCard id="object.entry" title="How it came in">
			<dl class="grid gap-4 sm:grid-cols-2">
				{@render field('Brought in by', data.entryParty?.name)}
				{@render field('Contact (staff only)', [data.entryParty?.email, data.entryParty?.phone].filter(Boolean).join(', '))}
				{@render field('Date received', formatDay(o.entryDate, df))}
				{@render field('Reason', lookup('entry_reason', o.entryReasonId))}
				{@render field('Receipt number', o.receiptNumber)}
				{@render field('Entry notes', o.entryNote)}
				{#if o.status === 'accessioned' || o.acquisitionMethodId}
					{@render field('Acquisition method', lookup('acquisition_method', o.acquisitionMethodId))}
					{@render field('Acquired from', data.acquisitionParty?.name)}
					{@render field('Date acquired', formatDay(o.acquisitionDate, df))}
					{@render field('Transfer of title', o.titleTransferred ? 'Confirmed' : 'Not confirmed')}
					{@render field('Approval note', o.acquisitionNote, true)}
				{/if}
				{#if o.decisionNote}{@render field('Decision note', o.decisionNote, true)}{/if}
				<UserFieldValues fields={uf('entry')} values={o.userFields} dateFormat={df} />
			</dl>
		</CollapsibleCard>

		{#if o.notes || uf('notes').length}
			<CollapsibleCard id="object.notes" title="Staff notes">
				{#if o.notes}<p class="text-sm whitespace-pre-line">{o.notes}</p>{/if}
				{#if uf('notes').length}
					<dl class="grid gap-4 sm:grid-cols-2 {o.notes ? 'mt-4' : ''}">
						<UserFieldValues fields={uf('notes')} values={o.userFields} dateFormat={df} />
					</dl>
				{/if}
			</CollapsibleCard>
		{/if}
	</div>

	<aside class="grid content-start gap-4">
		<div class="rounded-xl border bg-card p-3 shadow-xs">
			{#if primary}
				<a href="?tab=media"><Thumb mediaId={primary.id} size="medium" alt={primary.altText ?? o.title} class="aspect-square w-full" /></a>
				{#if primary.caption}<p class="mt-2 text-xs text-muted-foreground">{primary.caption}</p>{/if}
			{:else}
				<a href="?tab=media" class="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md bg-muted text-sm text-muted-foreground hover:underline">
					No image yet<span class="text-xs">Add one in Media</span>
				</a>
			{/if}
		</div>
		<div class="rounded-xl border bg-card p-4 text-sm shadow-xs">
			<dl class="grid gap-3">
				<div><dt class="text-xs text-muted-foreground">Location</dt><dd><a href="?tab=location" class="hover:underline">{data.locations.find((l) => l.id === o.currentLocationId)?.path ?? 'Retired location'}</a></dd></div>
				{#if data.group}<div><dt class="text-xs text-muted-foreground">Collection group</dt><dd><a href="/admin/objects?status=all&group={data.group.id}" class="hover:underline">{data.group.name}</a></dd></div>{/if}
				{#if data.parent}<div><dt class="text-xs text-muted-foreground">Part of</dt><dd><a href="/admin/objects/{data.parent.objectNumber}" class="hover:underline">{data.parent.accessionNumber ?? data.parent.objectNumber}, {data.parent.title}</a></dd></div>{/if}
				{#if data.parts.length}<div><dt class="text-xs text-muted-foreground">Parts</dt><dd><a href="?tab=parts" class="hover:underline">{data.parts.length} parts</a></dd></div>{/if}
				<div><dt class="text-xs text-muted-foreground">Last changed</dt><dd>{data.names.updatedBy ?? 'Unknown'}</dd></div>
			</dl>
		</div>
		{#if barcode}
			<div class="rounded-xl border bg-card p-4 shadow-xs">
				<p class="mb-2 text-xs text-muted-foreground">Barcode</p>
				<div class="flex h-16 items-center gap-2 rounded-md bg-white px-2 py-1.5">
					{#if hazards.length}<HazardIcon label="Hazardous object" class="h-11 w-12 shrink-0" />{/if}
					<div class="h-full min-w-0 flex-1">{@html barcode}</div>
				</div>
				<p class="mt-1 text-center font-mono text-sm">{o.objectNumber}</p>
				<div class="mt-4 flex items-start gap-3 border-t pt-4">
					<div class="size-24 shrink-0 rounded-md bg-white p-1">{@html qr}</div>
					<div class="min-w-0 text-xs">
						<p class="text-muted-foreground">QR code: opens this object on the public website</p>
						<a href={data.web.url} target="_blank" rel="noopener" class="mt-1 block break-all hover:underline">{data.web.url}</a>
						{#if webNote}<p class="mt-1 text-warning">{webNote}</p>{/if}
					</div>
				</div>
				{#if o.status !== 'deleted'}
					<Button variant="outline" size="sm" class="mt-3 w-full print:hidden" href="/admin/labels?ids={o.id}&back=/admin/objects/{o.objectNumber}"><Printer /> Print label</Button>
				{/if}
			</div>
		{/if}
	</aside>
</div>
