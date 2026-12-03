<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Alert, AlertDescription, AlertTitle } from '#lib/components/ui/alert/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import Download from '@lucide/svelte/icons/download';
	import HardDrive from '@lucide/svelte/icons/hard-drive';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Upload from '@lucide/svelte/icons/upload';

	let { data } = $props();
	type F = (typeof data.files)[number];

	// svelte-ignore state_referenced_locally
	let b = $state(structuredClone(data.backups));
	$effect(() => {
		b = structuredClone(data.backups);
	});
	let busy = $state(false);
	let uploading = $state(false);
	let restoreOpen = $state(false);
	let restoring = $state<F | null>(null);
	let confirmText = $state('');
	let restarting = $state(false);
	let deleting = $state<F | null>(null);
	let deleteOpen = $state(false);
	let uploadForm = $state<HTMLFormElement | null>(null);
	let fileInput = $state<HTMLInputElement | null>(null);

	const KIND: Record<string, string> = {
		nightly: 'Nightly',
		manual: 'Backed up by hand',
		'before-upgrade': 'Before an upgrade',
		'before-restore': 'Before a restore',
		uploaded: 'Uploaded',
		full: 'Full backup',
		other: 'Other'
	};
	function size(n: number) {
		if (n < 1024) return `${n} B`;
		if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
		if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
		return `${(n / 1024 / 1024 / 1024).toFixed(2)} GB`;
	}
	const when = (d: Date | string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);

	/** After a restore is requested the app restarts; wait for it, then go to sign in. */
	async function waitForRestart() {
		restarting = true;
		await new Promise((r) => setTimeout(r, 5000));
		for (let i = 0; i < 120; i++) {
			try {
				const r = await fetch('/healthz', { cache: 'no-store' });
				if (r.ok) {
					location.href = '/admin/settings/backups';
					return;
				}
			} catch {
				// still restarting
			}
			await new Promise((r) => setTimeout(r, 3000));
		}
	}
</script>

<PageHeader title="Backups" description="Nightly database backups, a full backup to download, and restore." helpTopic="settings-backups" />

{#if restarting}
	<Alert class="mb-4">
		<RotateCcw class="animate-spin" />
		<AlertTitle>Restoring the backup</AlertTitle>
		<AlertDescription>The app is restarting to restore the backup. This page reloads by itself when it is back, usually within a few minutes. You may need to sign in again.</AlertDescription>
	</Alert>
{/if}

{#if data.result}
	<Alert class="mb-4" variant={data.result.ok ? 'default' : 'destructive'}>
		<AlertTitle>{data.result.ok ? 'Last restore finished' : 'Last restore failed'}</AlertTitle>
		<AlertDescription>
			{data.result.file}, {when(data.result.finishedAt)}. {data.result.message}
			{#if data.result.safetyBackup}The data from just before the restore is kept as {data.result.safetyBackup}.{/if}
		</AlertDescription>
	</Alert>
{/if}

{#if data.pending}
	<Alert class="mb-4">
		<AlertTitle>A restore is waiting</AlertTitle>
		<AlertDescription>{data.pending.file} will be restored the next time the app starts (asked for by {data.pending.requestedBy}).</AlertDescription>
	</Alert>
{/if}

<div class="mb-4 grid gap-4 lg:grid-cols-2">
	<section class="grid content-start gap-3 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="font-semibold">Full backup</h2>
		<p class="text-sm text-muted-foreground">
			One zip with the database, every image, video and document, and any website template overrides. Download one regularly and keep it somewhere away from this server, such as a council file share or cloud storage.
		</p>
		<div class="flex flex-wrap gap-2">
			<Button href="/admin/settings/backups/download" data-sveltekit-reload><Download /> Download full backup</Button>
			<form method="POST" action="?/now" use:enhance={withToast({ setBusy: (v) => (busy = v) })}>
				<Button type="submit" variant="outline" disabled={busy}><HardDrive /> {busy ? 'Backing up...' : 'Back up database now'}</Button>
			</form>
		</div>
		<p class="text-xs text-muted-foreground">A large collection can take a while to download. Back up database now saves a database only copy in the list below.</p>
	</section>

	<form method="POST" action="?/save" use:enhance={withToast()} class="grid content-start gap-3 rounded-xl border bg-card p-5 shadow-xs">
		<div class="flex items-center gap-3">
			<Switch id="nightly" name="nightly" bind:checked={b.nightly} />
			<Label for="nightly">Nightly database backup <Badge variant={b.nightly ? 'success' : 'secondary'}>{b.nightly ? 'On' : 'Off'}</Badge></Label>
		</div>
		<div class="grid gap-3 sm:grid-cols-2">
			<div class="grid gap-2">
				<Label for="hour">Hour (0 to 23)</Label>
				<Input id="hour" name="hour" type="number" min={0} max={23} bind:value={b.hour} />
			</div>
			<div class="grid gap-2">
				<Label for="keepDays">Keep for (days)</Label>
				<Input id="keepDays" name="keepDays" type="number" min={1} max={365} bind:value={b.keepDays} />
			</div>
		</div>
		<p class="text-xs text-muted-foreground">
			Saved in the backups folder on this server (data/backups), using the time zone in Defaults ({data.timeZone}). Nightly backups hold the database only; images and documents are in the full backup.
		</p>
		<div class="flex justify-end"><Button type="submit">Save</Button></div>
	</form>
</div>

<section class="rounded-xl border bg-card shadow-xs">
	<div class="flex flex-wrap items-center gap-3 border-b p-4">
		<h2 class="flex-1 font-semibold">Backups on this server</h2>
		<form bind:this={uploadForm} method="POST" action="?/upload" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (v) => (uploading = v), onSuccess: () => uploadForm?.reset() })}>
			<input bind:this={fileInput} type="file" name="file" accept=".zip,.gz" class="sr-only" aria-label="Choose a backup file" onchange={() => uploadForm?.requestSubmit()} />
			<Button variant="outline" onclick={() => fileInput?.click()} disabled={uploading}><Upload /> {uploading ? 'Uploading...' : 'Upload a backup'}</Button>
		</form>
	</div>
	{#if data.files.length === 0}
		<p class="px-6 py-10 text-center text-sm text-muted-foreground">No backups yet. The first nightly backup appears here after {b.hour}:00, or choose Back up database now.</p>
	{:else}
		<ul class="divide-y">
			{#each data.files as f (f.name)}
				<li class="flex flex-wrap items-center gap-3 p-4">
					<div class="grid min-w-0 flex-1 gap-0.5">
						<p class="font-medium break-all">{f.name}</p>
						<p class="text-xs text-muted-foreground">
							{KIND[f.kind]}, {f.full ? 'database and media' : 'database only'}, {size(f.size)}, {when(f.createdAt)}
						</p>
					</div>
					<div class="flex flex-wrap gap-1">
						<Button variant="ghost" size="sm" href="/admin/settings/backups/file/{f.name}" data-sveltekit-reload><Download /> Download</Button>
						<Button variant="outline" size="sm" onclick={() => ((restoring = f), (confirmText = ''), (restoreOpen = true))} disabled={!data.restoreEnabled || !!data.pending}><RotateCcw /> Restore</Button>
						<Button variant="ghost" size="sm" class="text-destructive" onclick={() => ((deleting = f), (deleteOpen = true))}>Delete</Button>
					</div>
				</li>
			{/each}
		</ul>
	{/if}
	{#if !data.restoreEnabled}
		<p class="border-t px-4 py-3 text-xs text-muted-foreground">Restore runs inside the Docker container only. In development, restore by hand as described in Help.</p>
	{/if}
</section>

<Dialog.Root bind:open={restoreOpen}>
	<Dialog.Content>
		<Dialog.Title>Restore this backup?</Dialog.Title>
		{#if restoring}
			<form
				method="POST"
				action="?/restore"
				use:enhance={withToast({
					onSuccess: () => {
						restoreOpen = false;
						void waitForRestart();
					}
				})}
				class="grid gap-4"
			>
				<input type="hidden" name="name" value={restoring.name} />
				<div class="grid gap-2 text-sm">
					<p>
						Everything in the app goes back to how it was in <strong class="break-all">{restoring.name}</strong>. Changes made since then are replaced{restoring.full ? ', and the images and documents are replaced too' : '. Images and documents stay as they are'}.
					</p>
					<p>The app restarts and is offline for a few minutes. Anyone signed in is signed out. A copy of the current database is saved first, so you can go back.</p>
				</div>
				<div class="grid gap-2">
					<Label for="confirm">Type RESTORE to confirm</Label>
					<Input id="confirm" name="confirm" bind:value={confirmText} autocomplete="off" />
				</div>
				<div class="flex justify-end gap-2">
					<Button type="button" variant="outline" onclick={() => (restoreOpen = false)}>Cancel</Button>
					<Button type="submit" variant="destructive" disabled={confirmText.trim().toUpperCase() !== 'RESTORE'}>Restore and restart</Button>
				</div>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<Dialog.Root bind:open={deleteOpen}>
	<Dialog.Content>
		<Dialog.Title>Delete this backup file?</Dialog.Title>
		{#if deleting}
			<form method="POST" action="?/delete" use:enhance={withToast({ onSuccess: () => (deleteOpen = false) })} class="grid gap-4">
				<input type="hidden" name="name" value={deleting.name} />
				<p class="text-sm">This removes <strong class="break-all">{deleting.name}</strong> from the server for good. Your collection records are not affected.</p>
				<div class="flex justify-end gap-2">
					<Button type="button" variant="outline" onclick={() => (deleteOpen = false)}>Cancel</Button>
					<Button type="submit" variant="destructive">Delete file</Button>
				</div>
			</form>
		{/if}
	</Dialog.Content>
</Dialog.Root>
