<script lang="ts">
	import { formatDateTime, formatDay } from '#lib/format.ts';
	import type { RecordData } from './types.ts';

	let { data }: { data: RecordData } = $props();
	const EVENT: Record<string, string> = {
		entry: 'Received (Object entry)',
		review: 'Under review',
		approve: 'Approved for the collection',
		decline: 'Declined',
		accession: 'Accessioned',
		accession_number_change: 'Accession number changed',
		exit: 'Exited (Object exit completed)',
		exit_start: 'Exit started',
		exit_cancel: 'Exit cancelled',
		exit_reverse: 'Exit reversed (Admin)',
		import: 'Imported from CSV',
		import_undo: 'CSV import undone',
		delete: 'Deleted (entered in error)',
		restore: 'Restored',
		loan_out: 'Lent out (loan out)',
		loan_in: 'Arrived on loan in',
		loan_return: 'Loan returned',
		missing: 'Marked Missing (not found in a stocktake)',
		found: 'Found (no longer Missing)'
	};
	const ACTION: Record<string, string> = {
		create: 'Created',
		update: 'Edited',
		status: 'Status changed',
		approve: 'Approved',
		decline: 'Declined',
		'undo-decision': 'Decision undone',
		accession: 'Accessioned',
		'accession-number': 'Accession number changed',
		move: 'Moved',
		delete: 'Deleted',
		restore: 'Restored',
		'exit-start': 'Exit started',
		'exit-cancel': 'Exit cancelled',
		exit: 'Exited',
		'exit-reverse': 'Exit reversed',
		missing: 'Marked Missing',
		found: 'Marked as found',
		import: 'Imported from CSV',
		'import-undo': 'Import undone',
		retire: 'Retired',
		reorder: 'Order changed'
	};
	const TABLE: Record<string, string> = { story: 'Story', attachment: 'Attachment' };
	const actionLabel = (table: string, action: string) => {
		const a = ACTION[action] ?? action;
		return TABLE[table] ? `${TABLE[table]}: ${a.toLowerCase()}` : a;
	};
	const FIELD: Record<string, string> = {
		objectTypeId: 'Object type',
		materialIds: 'Materials',
		hazardIds: 'Hazards',
		hazardNote: 'Handling notes',
		subjectTags: 'Subject tags',
		heightMm: 'Height (mm)',
		widthMm: 'Width (mm)',
		depthMm: 'Depth (mm)',
		weightG: 'Weight (g)',
		conditionId: 'Condition',
		currentLocationId: 'Location',
		collectionGroupId: 'Collection group',
		parentId: 'Part of',
		restrictedReasonId: 'Restricted reason',
		featuredMediaId: 'Featured image',
		storyteller: 'Told by'
	};
	// User field changes are stored as "userFields.UF-0001"; show the field's name. Fields this person may not see
	// (restricted ones, for a User) are left out of the list.
	// Codes are unique across record types, so object and story fields share one map.
	const userFieldName = $derived(new Map([...data.userFields, ...data.storyFields].map((f) => [`userFields.${f.code}`, f.name])));
	const shownChange = (k: string) => !k.startsWith('userFields.') || userFieldName.has(k);
	const label = (k: string) => userFieldName.get(k) ?? FIELD[k] ?? k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()).replace(/ (\d)/, ' $1');
	const show = (v: unknown) => (v === null || v === undefined || v === '' ? 'empty' : Array.isArray(v) ? v.join(', ') || 'empty' : String(v));
	// Pick list id arrays are stored as ids; show their names (retired ones included).
	const ID_LISTS: Record<string, 'material' | 'hazard'> = { materialIds: 'material', hazardIds: 'hazard' };
	const showChange = (k: string, v: unknown) =>
		ID_LISTS[k] && Array.isArray(v) ? show(v.map((id) => data.lookups[ID_LISTS[k]].find((x) => x.id === id)?.label ?? `#${id}`)) : show(v);
	const fmt = (d: Date | string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);
</script>

<div class="grid gap-4 lg:grid-cols-2">
	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 font-semibold">Procedures</h2>
		<ol class="divide-y">
			{#each data.events as e (e.id)}
				<li class="px-5 py-3 text-sm">
					<p class="font-medium">{EVENT[e.type] ?? e.type}{#if e.details && typeof e.details === 'object' && 'accessionNumber' in e.details}: <span class="font-mono">{String(e.details.accessionNumber)}</span>{/if}</p>
					<p class="text-muted-foreground">
						{e.firstName ? `${e.firstName} ${e.lastName}` : 'System'}, {fmt(e.at)}{#if e.eventDate}, dated {formatDay(e.eventDate, data.display.dateFormat)}{/if}
					</p>
					{#if e.notes}<p class="mt-1 whitespace-pre-line">{e.notes}</p>{/if}
				</li>
			{:else}
				<li class="px-5 py-6 text-sm text-muted-foreground">No procedures recorded.</li>
			{/each}
		</ol>
	</section>
	<section class="rounded-xl border bg-card shadow-xs">
		<h2 class="border-b px-5 py-3 font-semibold">Change log</h2>
		<ol class="divide-y">
			{#each data.changes as c (c.id)}
				<li class="px-5 py-3 text-sm">
					<p class="font-medium">{actionLabel(c.table, c.action)}</p>
					<p class="text-muted-foreground">{c.firstName ? `${c.firstName} ${c.lastName}` : 'System'}, {fmt(c.at)}</p>
					{#if c.changes && typeof c.changes === 'object'}
						<ul class="mt-1 grid gap-0.5 text-xs">
							{#each Object.entries(c.changes as Record<string, { before: unknown; after: unknown }>).filter(([k]) => shownChange(k)) as [k, v] (k)}
								<li><span class="font-medium">{label(k)}:</span> {showChange(k, v.before)} <span aria-hidden="true">&rarr;</span><span class="sr-only">to</span> {showChange(k, v.after)}</li>
							{/each}
						</ul>
					{/if}
					{#if c.note}<p class="mt-1 text-xs">{c.note}</p>{/if}
				</li>
			{:else}
				<li class="px-5 py-6 text-sm text-muted-foreground">No changes recorded.</li>
			{/each}
		</ol>
	</section>
</div>
