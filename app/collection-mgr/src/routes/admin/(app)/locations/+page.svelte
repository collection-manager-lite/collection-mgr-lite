<script lang="ts">
	import { enhance } from '$app/forms';
	import { goto } from '$app/navigation';
	import { IntroBanner, PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import MapPin from '@lucide/svelte/icons/map-pin';
	import Plus from '@lucide/svelte/icons/plus';
	import type { SubmitFunction } from '$app/forms';
	import { normaliseLocationCode, suggestLocationCode } from '#lib/numbering.ts';
	import { toast } from 'svelte-sonner';

	let { data } = $props();
	type Row = (typeof data.rows)[number];

	let open = $state(false);
	let editing = $state<{
		id: number | null;
		code: string;
		codeTouched: boolean;
		name: string;
		kind: string;
		parentId: string;
		description: string;
		isPublicDisplay: boolean;
	}>({ id: null, code: '', codeTouched: false, name: '', kind: 'room', parentId: '', description: '', isPublicDisplay: false });

	const kindLabel = (k: string) => data.kinds.find((x) => x.value === k)?.label.split(' (')[0] ?? k;

	function startAdd(parent: Row | null) {
		editing = {
			id: null,
			code: '',
			codeTouched: false,
			name: '',
			kind: parent ? (parent.kind === 'site' ? 'building' : parent.kind === 'building' ? 'room' : 'unit') : 'building',
			parentId: parent ? String(parent.id) : '',
			description: '',
			isPublicDisplay: false
		};
		open = true;
	}
	function startEdit(row: Row) {
		editing = {
			id: row.id,
			code: row.code,
			codeTouched: true,
			name: row.name,
			kind: row.kind,
			parentId: row.parentId ? String(row.parentId) : '',
			description: row.description ?? '',
			isPublicDisplay: row.isPublicDisplay
		};
		open = true;
	}

	// A location cannot move inside itself or its own children.
	function descendantIds(id: number): Set<number> {
		const out = new Set<number>([id]);
		let grew = true;
		while (grew) {
			grew = false;
			for (const r of data.rows) if (r.parentId !== null && out.has(r.parentId) && !out.has(r.id)) {
				out.add(r.id);
				grew = true;
			}
		}
		return out;
	}
	const parentChoices = $derived.by(() => {
		const blocked = editing.id ? descendantIds(editing.id) : new Set<number>();
		return data.rows.filter((r) => r.active && !blocked.has(r.id));
	});

	const submit: SubmitFunction = () => {
		return async ({ result, update }) => {
			if (result.type === 'success') {
				const msg = (result.data as { ok?: string } | undefined)?.ok;
				if (msg && msg !== 'Order changed.') toast.success(msg);
				open = false;
			} else if (result.type === 'failure') {
				toast.error((result.data as { error?: string } | undefined)?.error ?? 'That did not work.');
			}
			await update({ reset: false, navigate: false });
		};
	};
</script>

<PageHeader title="Locations" description="Every place an object can be, from buildings to shelves." helpTopic="locations">
	{#snippet actions()}
		<Button onclick={() => startAdd(null)}><Plus /> Add location</Button>
	{/snippet}
</PageHeader>

<IntroBanner id="locations">
	Build your locations as a tree: a building, then rooms, then cases, shelves or boxes. Every object will always have one current
	location. New arrivals go to <strong>Intake</strong> until you move them.
</IntroBanner>

<div class="rounded-xl border bg-card shadow-xs">
	<div class="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
		<p class="text-sm text-muted-foreground">
			{data.rows.filter((r) => r.active).length} active locations
		</p>
		<label class="flex items-center gap-2 text-sm">
			<Switch
				checked={data.showRetired}
				onCheckedChange={(v) => goto(v ? '?retired=1' : '?', { replace: true, reset: false })}
				aria-label="Show retired locations"
			/>
			Show retired
		</label>
	</div>

	{#if data.rows.length <= 1}
		<div class="flex flex-col items-center gap-2 px-6 py-10 text-center">
			<MapPin class="size-8 text-muted-foreground" />
			<p class="font-medium">Only the Intake location so far</p>
			<p class="max-w-md text-sm text-muted-foreground">
				Start with your building, then add rooms, cases and shelves inside it. You can rename or reorder them at any time.
			</p>
			<Button class="mt-2" onclick={() => startAdd(null)}><Plus /> Add your first building</Button>
		</div>
	{/if}

	{#if data.rows.length}
		<ul class="divide-y" aria-label="Location tree">
			{#each data.rows as row (row.id)}
				<li class="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5 {row.active ? '' : 'bg-muted/50 text-muted-foreground'}">
					<div class="flex min-w-0 flex-1 items-center gap-2" style="padding-left:{row.depth * 1.5}rem">
						{#if row.depth > 0}<span class="text-muted-foreground" aria-hidden="true">└</span>{/if}
						<span class="truncate font-medium">{row.name}</span>
						<code class="rounded bg-muted px-1.5 py-0.5 text-xs">{row.code}</code>
						{#if data.counts[row.id]}<span class="text-xs text-muted-foreground tabular-nums"
								>{data.counts[row.id]} object{data.counts[row.id] === 1 ? '' : 's'}</span
							>{/if}
						<Badge variant="secondary">{kindLabel(row.kind)}</Badge>
						{#if row.id === data.intakeLocationId}<Badge>Intake</Badge>{/if}
						{#if row.isPublicDisplay}<Badge variant="success">On public display</Badge>{/if}
						{#if !row.active}<Badge variant="outline">Retired</Badge>{/if}
					</div>
					<div class="flex items-center gap-1">
						{#if row.active}
							<form method="POST" action="?/move" use:enhance={submit} class="flex">
								<input type="hidden" name="id" value={row.id} />
								<Button type="submit" name="direction" value="up" variant="ghost" size="icon" aria-label="Move {row.name} up"
									><ChevronUp /></Button
								>
								<Button type="submit" name="direction" value="down" variant="ghost" size="icon" aria-label="Move {row.name} down"
									><ChevronDown /></Button
								>
							</form>
							<Button variant="outline" size="sm" onclick={() => startAdd(row)} aria-label="Add a location inside {row.name}"
								><Plus /> Inside</Button
							>
							<Button variant="outline" size="sm" onclick={() => startEdit(row)}>Edit</Button>
						{:else}
							<form method="POST" action="?/restore" use:enhance={submit}>
								<input type="hidden" name="id" value={row.id} />
								<Button type="submit" variant="outline" size="sm">Restore</Button>
							</form>
						{/if}
					</div>
				</li>
			{/each}
		</ul>
	{/if}
</div>

<Sheet.Root bind:open>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">{editing.id ? 'Edit location' : 'Add a location'}</Sheet.Title>
		<form method="POST" action={editing.id ? '?/update' : '?/create'} use:enhance={submit} class="grid gap-4">
			{#if editing.id}<input type="hidden" name="id" value={editing.id} />{/if}
			<div class="grid gap-2">
				<Label for="loc-name">Name</Label>
				<Input
					id="loc-name"
					name="name"
					bind:value={editing.name}
					required
					placeholder="For example Main Hall"
					oninput={() => {
						if (!editing.codeTouched) editing.code = suggestLocationCode(editing.name);
					}}
				/>
			</div>
			<div class="grid gap-2">
				<Label for="loc-code">Code</Label>
				<Input
					id="loc-code"
					name="code"
					bind:value={editing.code}
					required
					maxlength={30}
					class="font-mono uppercase"
					placeholder="For example STORE-A"
					oninput={() => (editing.codeTouched = true)}
					onblur={() => (editing.code = normaliseLocationCode(editing.code))}
					aria-describedby="loc-code-hint"
				/>
				<p id="loc-code-hint" class="text-xs text-muted-foreground">
					A short unique code for labels and CSV files. Letters, numbers and hyphens, for example MAIN-HALL-C3.
				</p>
			</div>
			<div class="grid gap-2">
				<Label for="loc-kind">Kind</Label>
				<NativeSelect class="w-full" id="loc-kind" name="kind" bind:value={editing.kind}>
					{#each data.kinds as k (k.value)}<option value={k.value}>{k.label}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="loc-parent">Inside</Label>
				<NativeSelect class="w-full" id="loc-parent" name="parentId" bind:value={editing.parentId}>
					<option value="">Nothing (top level)</option>
					{#each parentChoices as p (p.id)}<option value={String(p.id)}>{p.path}</option>{/each}
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="loc-desc">Notes</Label>
				<Textarea id="loc-desc" name="description" bind:value={editing.description} rows={3} />
			</div>
			<label class="flex items-start gap-3 text-sm">
				<Switch name="isPublicDisplay" bind:checked={editing.isPublicDisplay} class="mt-0.5" />
				<span
					><span class="font-medium">Public display</span><br /><span class="text-muted-foreground"
						>Visitors can see objects here. The website can then say "currently on display".</span
					></span
				>
			</label>
			<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
				{#if editing.id && editing.id !== data.intakeLocationId}
					<Button type="submit" variant="ghost" formaction="?/retire" class="text-destructive">Retire</Button>
				{:else}<span></span>{/if}
				<Button type="submit">{editing.id ? 'Save location' : 'Add location'}</Button>
			</div>
		</form>
	</Sheet.Content>
</Sheet.Root>
