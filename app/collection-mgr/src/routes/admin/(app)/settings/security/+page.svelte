<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	let s = $state(structuredClone(data.security));
	$effect(() => {
		s = structuredClone(data.security);
	});
	const when = (d: string) => formatDateTime(d, data.display.dateFormat, data.display.timeZone);
</script>

<PageHeader title="Sign in security" description="Limits that stop people guessing sign in codes or flooding someone's inbox." helpTopic="settings-security" />

<form method="POST" action="?/save" use:enhance={withToast()} class="mb-4 grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<h2 class="font-semibold">Sign in codes</h2>
	<div class="grid gap-4 sm:grid-cols-3">
		<div class="grid gap-2">
			<Label for="codesPerEmail">Codes for one email</Label>
			<Input id="codesPerEmail" name="codesPerEmail" type="number" min={1} max={100} bind:value={s.codesPerEmail} />
			<p class="text-xs text-muted-foreground">How many codes one email address can ask for in each counting period. 5 at install.</p>
		</div>
		<div class="grid gap-2">
			<Label for="codesPerAddress">Codes for one device address</Label>
			<Input id="codesPerAddress" name="codesPerAddress" type="number" min={1} max={1000} bind:value={s.codesPerAddress} />
			<p class="text-xs text-muted-foreground">Across every email, from one internet address. Raise it if many staff share one office connection. 20 at install.</p>
		</div>
		<div class="grid gap-2">
			<Label for="windowMinutes">Counting period (minutes)</Label>
			<Input id="windowMinutes" name="windowMinutes" type="number" min={1} max={1440} bind:value={s.windowMinutes} />
			<p class="text-xs text-muted-foreground">15 at install.</p>
		</div>
	</div>
	<h2 class="border-t pt-4 font-semibold">Wrong codes</h2>
	<div class="grid gap-4 sm:grid-cols-3">
		<div class="grid gap-2">
			<Label for="wrongCodesBeforeLock">Wrong codes before a pause</Label>
			<Input id="wrongCodesBeforeLock" name="wrongCodesBeforeLock" type="number" min={3} max={100} bind:value={s.wrongCodesBeforeLock} />
			<p class="text-xs text-muted-foreground">Wrong codes in a row for one email before signing in with it is paused. 10 at install.</p>
		</div>
		<div class="grid gap-2">
			<Label for="lockMinutes">Pause length (minutes)</Label>
			<Input id="lockMinutes" name="lockMinutes" type="number" min={1} max={1440} bind:value={s.lockMinutes} />
			<p class="text-xs text-muted-foreground">60 at install. You can lift a pause early below.</p>
		</div>
		<div class="grid gap-2">
			<Label for="setupCodeAttempts">Wrong setup codes before a pause</Label>
			<Input id="setupCodeAttempts" name="setupCodeAttempts" type="number" min={3} max={100} bind:value={s.setupCodeAttempts} />
			<p class="text-xs text-muted-foreground">Only matters for a new installation. The setup wizard pauses for a minute. 5 at install.</p>
		</div>
	</div>
	<div class="flex justify-end border-t pt-4"><Button type="submit">Save</Button></div>
</form>

<section class="rounded-xl border bg-card shadow-xs">
	<h2 class="border-b p-4 font-semibold">Paused email addresses</h2>
	{#if data.locked.length === 0}
		<p class="px-6 py-8 text-center text-sm text-muted-foreground">No email address is paused. When someone types too many wrong codes, their address shows here until the pause ends.</p>
	{:else}
		<ul class="divide-y">
			{#each data.locked as l (l.email)}
				<li class="flex flex-wrap items-center gap-3 p-4">
					<div class="min-w-0 flex-1">
						<p class="truncate font-medium">{l.email}</p>
						<p class="text-xs text-muted-foreground">Paused until {when(l.lockedUntil)}</p>
					</div>
					<form method="POST" action="?/unlock" use:enhance={withToast()}>
						<input type="hidden" name="email" value={l.email} />
						<Button variant="outline" type="submit">Lift pause</Button>
					</form>
				</li>
			{/each}
		</ul>
	{/if}
</section>
