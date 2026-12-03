<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import * as Sheet from '#lib/components/ui/sheet/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import Plus from '@lucide/svelte/icons/plus';

	let { data } = $props();
	type R = (typeof data.rights)[number];
	let open = $state(false);
	let editing = $state({ id: 0, label: '', licenceCode: '', url: '', holder: '', notes: '', active: true });
	function start(r: R | null) {
		editing = r
			? { id: r.id, label: r.label, licenceCode: r.licenceCode ?? '', url: r.url ?? '', holder: r.holder ?? '', notes: r.notes ?? '', active: r.active }
			: { id: 0, label: '', licenceCode: '', url: '', holder: '', notes: '', active: true };
		open = true;
	}
	const activeRights = $derived(data.rights.filter((r) => r.active));
</script>

<PageHeader title="Licences and rights" description="The rights statements you can attach to images, and the defaults for new records." helpTopic="settings-licences">
	{#snippet actions()}<Button onclick={() => start(null)}><Plus /> Add rights statement</Button>{/snippet}
</PageHeader>

<form method="POST" action="?/defaults" use:enhance={withToast()} class="mb-4 grid gap-4 rounded-xl border bg-card p-5 shadow-xs md:grid-cols-[1fr_1fr_auto] md:items-end">
	<div class="grid gap-2">
		<Label for="defaultMediaRightsId">Default for new images</Label>
		<NativeSelect class="w-full" id="defaultMediaRightsId" name="defaultMediaRightsId" value={data.licensing.defaultMediaRightsId ? String(data.licensing.defaultMediaRightsId) : ''}>
			<option value="">None (set each one)</option>
			{#each activeRights as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
		</NativeSelect>
	</div>
	<div class="grid gap-2">
		<Label for="objectTextRightsId">Licence for object descriptions</Label>
		<NativeSelect class="w-full" id="objectTextRightsId" name="objectTextRightsId" value={data.licensing.objectTextRightsId ? String(data.licensing.objectTextRightsId) : ''}>
			<option value="">None</option>
			{#each activeRights as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
		</NativeSelect>
	</div>
	<Button type="submit">Save defaults</Button>
</form>

<form method="POST" action="?/source" use:enhance={withToast()} class="mb-4 grid gap-4 rounded-xl border bg-card p-5 shadow-xs md:grid-cols-[1fr_auto] md:items-end">
	<div class="grid gap-2">
		<Label for="sourceCodeUrl">Source code address</Label>
		<Input id="sourceCodeUrl" name="sourceCodeUrl" type="url" required value={data.licensing.sourceCodeUrl} />
		<p class="text-xs text-muted-foreground">
			Shown as the Source code link on the About page. Leave it as it is unless you have changed the app's code: then the AGPL licence asks you to point it at the source of your changed version. See <a class="underline" href="/admin/help/about">About and licence</a>.
		</p>
	</div>
	<Button type="submit">Save</Button>
</form>

<ul class="divide-y rounded-xl border bg-card shadow-xs">
	{#each data.rights as r (r.id)}
		<li class="flex flex-wrap items-center gap-3 px-4 py-3 {r.active ? '' : 'text-muted-foreground'}">
			<div class="min-w-0 flex-1">
				<p class="font-medium">{r.label} {#if r.licenceCode}<Badge variant="outline">{r.licenceCode}</Badge>{/if} {#if !r.active}<Badge variant="outline">Retired</Badge>{/if}</p>
				{#if r.url}<a href={r.url} target="_blank" rel="noreferrer" class="text-xs text-muted-foreground hover:underline">{r.url}</a>{/if}
			</div>
			<Button variant="outline" size="sm" onclick={() => start(r)}>Edit</Button>
		</li>
	{/each}
</ul>

<Sheet.Root bind:open>
	<Sheet.Content class="overflow-y-auto p-6">
		<Sheet.Title class="text-lg font-semibold">{editing.id ? 'Edit rights statement' : 'Add a rights statement'}</Sheet.Title>
		<form method="POST" action="?/save" use:enhance={withToast({ onSuccess: () => (open = false) })} class="mt-4 grid gap-4">
			{#if editing.id}<input type="hidden" name="id" value={editing.id} />{/if}
			<div class="grid gap-2"><Label for="r-label">Name</Label><Input id="r-label" name="label" bind:value={editing.label} required /></div>
			<div class="grid gap-2"><Label for="r-code">Short code</Label><Input id="r-code" name="licenceCode" bind:value={editing.licenceCode} placeholder="For example CC BY 4.0" /></div>
			<div class="grid gap-2"><Label for="r-url">Link to the licence</Label><Input id="r-url" name="url" type="url" bind:value={editing.url} placeholder="https://" /></div>
			<div class="grid gap-2"><Label for="r-holder">Rights holder</Label><Input id="r-holder" name="holder" bind:value={editing.holder} placeholder="Leave empty if it varies" /></div>
			<div class="grid gap-2"><Label for="r-notes">Notes</Label><Textarea id="r-notes" name="notes" bind:value={editing.notes} rows={2} /></div>
			<div class="flex flex-wrap justify-between gap-2 border-t pt-4">
				{#if editing.id}
					<Button type="submit" variant="ghost" formaction={editing.active ? '?/retire' : '?/restore'} class={editing.active ? 'text-destructive' : ''}>{editing.active ? 'Retire' : 'Restore'}</Button>
				{:else}<span></span>{/if}
				<Button type="submit">Save</Button>
			</div>
		</form>
	</Sheet.Content>
</Sheet.Root>
