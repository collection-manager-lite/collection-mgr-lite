<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	// Local copy for editing; the $effect below resets it after each save.
	// svelte-ignore state_referenced_locally
	let f = $state(structuredClone(data.features));
	$effect(() => {
		f = structuredClone(data.features);
	});
	let busy = $state(false);
</script>

<PageHeader
	title="Features"
	description="Turn optional features on or off. Everything public is off when the app is installed."
	helpTopic="settings-features"
/>

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="rounded-xl border bg-card p-5 shadow-xs">
	<div class="divide-y">
		<div class="flex gap-4 pb-5">
			<Switch id="publicWebsite" name="publicWebsite" bind:checked={f.publicWebsite} class="mt-0.5" />
			<div class="grid flex-1 gap-1">
				<Label for="publicWebsite">Public website <Badge variant={f.publicWebsite ? 'success' : 'secondary'}>{f.publicWebsite ? 'On' : 'Off'}</Badge></Label>
				<p class="text-sm text-muted-foreground">
					A fast static website of objects marked Public, with your branding. It is rebuilt when someone clicks Publish website, so
					visitors never touch your database. While off, the site address goes to the staff sign in page.
				</p>
				<p class="text-xs text-muted-foreground">
					Switching off takes the website down straight away; switching on again brings back the last published version. You can
					publish and preview while it is off. <a href="/admin/website" class="underline">Go to Website</a>
				</p>
				<div class="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
					<div class="grid gap-2">
						<Label for="autoPublish">Auto publish</Label>
						<NativeSelect class="w-full" id="autoPublish" name="autoPublish" bind:value={f.autoPublish}>
							<option value="off">Off, publish by hand</option>
							<option value="nightly">Every night</option>
							<option value="after-changes">A set time after the last change</option>
						</NativeSelect>
					</div>
					{#if f.autoPublish === 'after-changes'}
						<div class="grid gap-2">
							<Label for="delay">Minutes after the last change</Label>
							<Input id="delay" name="autoPublishDelayMinutes" type="number" min={5} max={1440} bind:value={f.autoPublishDelayMinutes} />
						</div>
					{:else}
						<input type="hidden" name="autoPublishDelayMinutes" value={f.autoPublishDelayMinutes} />
					{/if}
					{#if f.autoPublish === 'nightly'}
						<div class="grid gap-2">
							<Label for="hour">Hour of the night (0 to 23)</Label>
							<Input id="hour" name="autoPublishHour" type="number" min={0} max={23} bind:value={f.autoPublishHour} />
						</div>
					{:else}
						<input type="hidden" name="autoPublishHour" value={f.autoPublishHour} />
					{/if}
					<p class="text-xs text-muted-foreground sm:col-span-2">
						Off by default. Auto publish only runs when something has changed since the last publish, and uses the time zone in
						Defaults.
					</p>
				</div>
			</div>
		</div>

		<div class="flex gap-4 py-5">
			<Switch id="openApi" name="openApi" bind:checked={f.openApi} class="mt-0.5" />
			<div class="grid flex-1 gap-1">
				<Label for="openApi">Open API <Badge variant={f.openApi ? 'success' : 'secondary'}>{f.openApi ? 'On' : 'Off'}</Badge></Label>
				<p class="text-sm text-muted-foreground">
					A read only data feed of Public objects for other websites and aggregators, such as Trove. Includes rights and image links.
					Never includes valuations, people's contact details or anything Private or Restricted.
				</p>
			</div>
		</div>

		<div class="flex gap-4 py-5">
			<Switch id="builtSiteDownload" name="builtSiteDownload" bind:checked={f.builtSiteDownload} class="mt-0.5" />
			<div class="grid flex-1 gap-1">
				<Label for="builtSiteDownload">Built site download <Badge variant={f.builtSiteDownload ? 'success' : 'secondary'}>{f.builtSiteDownload ? 'On' : 'Off'}</Badge></Label>
				<p class="text-sm text-muted-foreground">Lets Admins download the last published website as plain files, to host somewhere else such as council web hosting.</p>
			</div>
		</div>

		<div class="flex gap-4 pt-5">
			<Switch id="emailReminders" name="emailReminders" bind:checked={f.emailReminders} class="mt-0.5" />
			<div class="grid flex-1 gap-1">
				<Label for="emailReminders">Email reminders for waiting objects <Badge variant={f.emailReminders ? 'success' : 'secondary'}>{f.emailReminders ? 'On' : 'Off'}</Badge></Label>
				<p class="text-sm text-muted-foreground">Emails Admins once a week when objects have waited in Object entry for longer than the waiting time in Defaults. On at install; nothing is sent in a week with no waiting objects.</p>
				<div class="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
					<div class="grid gap-2">
						<Label for="reminderDay">Day</Label>
						<NativeSelect class="w-full" id="reminderDay" name="reminderDay" value={String(f.reminderDay)} onchange={(e) => (f.reminderDay = Number(e.currentTarget.value))}>
							{#each ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as d, i (d)}<option value={String(i)}>{d}</option>{/each}
						</NativeSelect>
					</div>
					<div class="grid gap-2">
						<Label for="reminderHour">Hour (0 to 23)</Label>
						<Input id="reminderHour" name="reminderHour" type="number" min={0} max={23} bind:value={f.reminderHour} />
					</div>
					<p class="text-xs text-muted-foreground sm:col-span-2">Uses the time zone in Defaults. Needs working mail settings in Email.</p>
				</div>
			</div>
		</div>
	</div>
	<div class="mt-5 flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" onclick={() => (f = structuredClone(data.features))}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save features</Button>
	</div>
</form>
