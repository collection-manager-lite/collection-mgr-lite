<script lang="ts">
	import { enhance } from '$app/forms';
	import Thumb from '#lib/components/records/thumb.svelte';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Checkbox } from '#lib/components/ui/checkbox/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { withToast } from '#lib/forms.ts';

	interface Candidate {
		id: number;
		objectNumber: string;
		accessionNumber: string | null;
		title: string;
		primaryMediaId: number | null;
		parts: number;
		otherLoan: string | null;
	}

	/** Pick objects to add to a loan out. Objects already on another open loan are shown with a warning and can still be added to a request. */
	let { open = $bindable(false), loanId, loanNumber }: { open?: boolean; loanId: number; loanNumber: string } = $props();

	let q = $state('');
	let rows = $state<Candidate[]>([]);
	let more = $state(false);
	let loading = $state(false);
	let busy = $state(false);
	/** Chosen objects, kept while the search changes so people can pick from several searches. */
	let chosen = $state<Map<number, Candidate>>(new Map());
	let timer: ReturnType<typeof setTimeout> | undefined;
	let seq = 0;

	async function search(term: string) {
		const mine = ++seq;
		loading = true;
		try {
			const res = await fetch(`/admin/loans/${loanId}/candidates?q=${encodeURIComponent(term)}`);
			if (mine !== seq || !res.ok) return;
			const data = (await res.json()) as { rows: Candidate[]; more: boolean };
			rows = data.rows;
			more = data.more;
		} finally {
			if (mine === seq) loading = false;
		}
	}

	// Start fresh each time the dialog opens.
	$effect(() => {
		if (open) {
			q = '';
			chosen = new Map();
			search('');
		}
	});

	function onInput() {
		clearTimeout(timer);
		timer = setTimeout(() => search(q), 250);
	}

	function toggle(c: Candidate, on: boolean) {
		const next = new Map(chosen);
		if (on) next.set(c.id, c);
		else next.delete(c.id);
		chosen = next;
	}

	const moving = $derived([...chosen.values()].filter((c) => c.otherLoan));
	const allShownOn = $derived(rows.length > 0 && rows.every((r) => chosen.has(r.id)));
	function toggleAllShown(on: boolean) {
		const next = new Map(chosen);
		for (const r of rows) on ? next.set(r.id, r) : next.delete(r.id);
		chosen = next;
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="sm:max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Add objects to loan {loanNumber}</Dialog.Title>
			<Dialog.Description>
				Search by object number, accession number or title, tick the objects you want, then choose Add. Only accessioned objects that are not
				leaving can be lent. Parts always go with their whole.
			</Dialog.Description>
		</Dialog.Header>
		<Input type="search" bind:value={q} oninput={onInput} placeholder="Search by number or title" aria-label="Search objects to add" />
		<div class="max-h-[50vh] overflow-y-auto rounded-md border">
			{#if rows.length}
				<label class="flex items-center gap-3 border-b bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
					<Checkbox checked={allShownOn} onCheckedChange={(v) => toggleAllShown(!!v)} aria-label="Select all shown" />
					Select all shown
				</label>
				<ul class="divide-y">
					{#each rows as r (r.id)}
						<li>
							<label class="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-muted/50">
								<Checkbox checked={chosen.has(r.id)} onCheckedChange={(v) => toggle(r, !!v)} aria-label="Select {r.objectNumber}" />
								<Thumb mediaId={r.primaryMediaId} class="size-9" />
								<span class="min-w-0 flex-1">
									<span class="block truncate font-medium">{r.title}</span>
									<span class="block text-xs text-muted-foreground"
										>{r.accessionNumber ? `${r.accessionNumber} · ${r.objectNumber}` : r.objectNumber}{#if r.parts}, assembly with {r.parts} part{r.parts === 1
												? ''
												: 's'} (added too){/if}</span
									>
								</span>
								{#if r.otherLoan}<Badge variant="warning" class="shrink-0" title="Also on loan {r.otherLoan}">On {r.otherLoan}</Badge>{/if}
							</label>
						</li>
					{/each}
				</ul>
				{#if more}<p class="border-t px-3 py-2 text-xs text-muted-foreground">Showing the first 50 matches. Search for more.</p>{/if}
			{:else}
				<p class="px-3 py-8 text-center text-muted-foreground">
					{loading ? 'Searching...' : q ? 'No objects match. Objects already on this loan, not yet accessioned, leaving or exited are not shown.' : 'No objects can be added.'}
				</p>
			{/if}
		</div>
		{#if moving.length}
			<p class="rounded-md border border-warning/40 bg-warning-bg px-3 py-2 text-warning" role="status">
				{moving.length === 1 ? '1 chosen object is' : `${moving.length} chosen objects are`} already on another loan that is not finished, so
				{moving.length === 1 ? 'it' : 'they'} will be left out.
			</p>
		{/if}
		<form
			method="POST"
			action="?/add"
			use:enhance={withToast({ setBusy: (b) => (busy = b), onSuccess: () => (open = false) })}
			class="flex flex-wrap items-center justify-between gap-2"
		>
			{#each [...chosen.keys()] as id (id)}<input type="hidden" name="ids" value={id} />{/each}
			<span class="text-muted-foreground">{chosen.size} chosen</span>
			<span class="flex gap-2">
				<Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit" disabled={busy || chosen.size === 0}>Add {chosen.size || ''} to loan</Button>
			</span>
		</form>
	</Dialog.Content>
</Dialog.Root>
