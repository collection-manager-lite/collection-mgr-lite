<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import Copy from '@lucide/svelte/icons/copy';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Plus from '@lucide/svelte/icons/plus';

	let { data, form } = $props();
	// svelte-ignore state_referenced_locally
	let a = $state(structuredClone(data.api));
	$effect(() => {
		a = structuredClone(data.api);
	});
	// svelte-ignore state_referenced_locally
	let apiOn = $state(data.apiOn);
	$effect(() => {
		apiOn = data.apiOn;
	});
	let createOpen = $state(false);
	let shown = $state<{ key: string; name: string } | null>(null);
	let createForm = $state<HTMLFormElement | null>(null);
	let lastShown = '';
	$effect(() => {
		const k = form && 'newKey' in form ? String(form.newKey) : '';
		if (k && k !== lastShown) {
			lastShown = k;
			shown = { key: k, name: String(form && 'newKeyName' in form ? form.newKeyName : '') };
			createOpen = false;
			createForm?.reset();
		}
	});
	const when = (d: Date | string | null) => (d ? formatDateTime(d, data.display.dateFormat, data.display.timeZone) : 'Never');
	const active = $derived(data.keys.filter((k) => k.active));
	const revoked = $derived(data.keys.filter((k) => !k.active));
</script>

<PageHeader title="Open API" description="A read only data feed of Public objects for other websites and aggregators." helpTopic="settings-api" />

<form method="POST" action="?/toggle" use:enhance={withToast()} class="mb-4 grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div class="flex gap-4">
		<Switch id="openApi" name="openApi" bind:checked={apiOn} class="mt-0.5" />
		<div class="grid flex-1 gap-1">
			<Label for="openApi">Open API <Badge variant={apiOn ? 'success' : 'secondary'}>{apiOn ? 'On' : 'Off'}</Badge></Label>
			<p class="text-sm text-muted-foreground">
				A read only data feed of Public objects for other websites and aggregators, such as Trove. Includes rights and image links.
				Never includes valuations, people's contact details or anything Private or Restricted.
			</p>
			<p class="text-xs text-muted-foreground">
				Off when the app is installed. While off, every address under /api/v1 answers "not found". You can set limits and make keys
				before switching it on.
			</p>
		</div>
	</div>
	{#if data.apiOn}
		<div class="flex flex-wrap items-center gap-3 rounded-lg border p-3 text-sm">
			<span class="font-mono break-all">{data.origin}/api/v1</span>
			<span class="ml-auto flex flex-wrap gap-2">
				<Button variant="outline" size="sm" href="/api/v1/docs" target="_blank" rel="noopener"><ExternalLink /> Guide for developers</Button>
				<Button variant="ghost" size="sm" href="/api/v1/openapi.json" target="_blank" rel="noopener">OpenAPI description</Button>
			</span>
		</div>
	{/if}
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" onclick={() => (apiOn = data.apiOn)}>Cancel</Button>
		<Button type="submit">Save</Button>
	</div>
</form>

<form method="POST" action="?/save" use:enhance={withToast()} class="mb-4 grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div class="flex gap-4">
		<Switch id="requireKey" name="requireKey" bind:checked={a.requireKey} class="mt-0.5" />
		<div class="grid gap-1">
			<Label for="requireKey">Require a key</Label>
			<p class="text-sm text-muted-foreground">Off: anyone can read the API, and keys only raise the limit and show who is using it. On: only people you give a key to can use it.</p>
		</div>
	</div>
	<div class="grid gap-4 sm:grid-cols-2">
		<div class="grid gap-2">
			<Label for="perMinute">Requests a minute without a key</Label>
			<Input id="perMinute" name="perMinute" type="number" min={1} max={10000} bind:value={a.perMinute} disabled={a.requireKey} />
			{#if a.requireKey}<input type="hidden" name="perMinute" value={a.perMinute} />{/if}
			<p class="text-xs text-muted-foreground">For each visitor address. 60 at install.</p>
		</div>
		<div class="grid gap-2">
			<Label for="keyPerMinute">Requests a minute with a key</Label>
			<Input id="keyPerMinute" name="keyPerMinute" type="number" min={1} max={100000} bind:value={a.keyPerMinute} />
			<p class="text-xs text-muted-foreground">For each key. 600 at install.</p>
		</div>
	</div>
	<div class="flex justify-end border-t pt-4"><Button type="submit">Save</Button></div>
</form>

<section class="rounded-xl border bg-card shadow-xs">
	<div class="flex flex-wrap items-center gap-3 border-b p-4">
		<h2 class="flex-1 font-semibold">Keys</h2>
		<Button onclick={() => (createOpen = true)}><Plus /> Make a key</Button>
	</div>
	{#if active.length === 0}
		<p class="px-6 py-8 text-center text-sm text-muted-foreground">No keys yet. Make one for each website or organisation that uses your data, so you can see who uses it and stop one without affecting the others.</p>
	{:else}
		<ul class="divide-y">
			{#each active as k (k.id)}
				<li class="flex flex-wrap items-center gap-3 p-4">
					<div class="grid min-w-0 flex-1 gap-0.5">
						<p class="font-medium">{k.name} <span class="font-mono text-xs text-muted-foreground">{k.prefix}...</span></p>
						{#if k.note}<p class="text-sm text-muted-foreground">{k.note}</p>{/if}
						<p class="text-xs text-muted-foreground">{k.requestCount} requests, last used {when(k.lastUsedAt)}. Made {when(k.createdAt)}.</p>
					</div>
					<form method="POST" action="?/revoke" use:enhance={withToast()}>
						<input type="hidden" name="id" value={k.id} />
						<Button type="submit" variant="ghost" size="sm" class="text-destructive" onclick={(e) => { if (!confirm(`Revoke the key for ${k.name}? Requests using it will be refused.`)) e.preventDefault(); }}>Revoke</Button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
	{#if revoked.length}
		<details class="border-t px-4 py-3 text-sm">
			<summary class="cursor-pointer text-muted-foreground">{revoked.length} revoked {revoked.length === 1 ? 'key' : 'keys'}</summary>
			<ul class="mt-2 grid gap-1 text-muted-foreground">
				{#each revoked as k (k.id)}<li>{k.name} <span class="font-mono text-xs">{k.prefix}...</span>, revoked {when(k.revokedAt)}, {k.requestCount} requests</li>{/each}
			</ul>
		</details>
	{/if}
</section>

<Dialog.Root bind:open={createOpen}>
	<Dialog.Content>
		<Dialog.Title>Make a key</Dialog.Title>
		<form
			bind:this={createForm}
			method="POST"
			action="?/create"
			use:enhance={withToast()}
			class="grid gap-4"
		>
			<div class="grid gap-2">
				<Label for="k-name">Who is it for?</Label>
				<Input id="k-name" name="name" required maxlength={100} placeholder="For example: Trove, or Council website" />
			</div>
			<div class="grid gap-2">
				<Label for="k-note">Note <span class="font-normal text-muted-foreground">(optional)</span></Label>
				<Input id="k-note" name="note" maxlength={500} placeholder="Contact person, or what they use it for" />
			</div>
			<div class="flex justify-end gap-2">
				<Button type="button" variant="outline" onclick={() => (createOpen = false)}>Cancel</Button>
				<Button type="submit">Make key</Button>
			</div>
		</form>
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root open={!!shown} onOpenChange={(v) => !v && (shown = null)}>
	<Dialog.Content>
		<Dialog.Title>Key for {shown?.name}</Dialog.Title>
		{#if shown}
			<p class="text-sm">Copy this key now and send it to them securely. It is only shown once; if it is lost, revoke it and make a new one.</p>
			<div class="flex items-center gap-2 rounded-lg border bg-muted p-3">
				<code class="min-w-0 flex-1 font-mono text-sm break-all">{shown.key}</code>
				<Button variant="outline" size="sm" onclick={() => navigator.clipboard?.writeText(shown!.key)}><Copy /> Copy</Button>
			</div>
			<p class="text-xs text-muted-foreground">They send it in the X-API-Key header with each request.</p>
			<div class="flex justify-end"><Button onclick={() => (shown = null)}>Done</Button></div>
		{/if}
	</Dialog.Content>
</Dialog.Root>
