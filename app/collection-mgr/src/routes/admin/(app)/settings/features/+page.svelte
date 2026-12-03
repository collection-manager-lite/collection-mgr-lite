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
	import { resetIntros } from '#lib/intro.ts';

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
	description="Turn optional features on or off. Everything public is off when the app is installed. The public website switches are in Website and the open API switch is in Open API."
	helpTopic="settings-features"
/>

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="rounded-xl border bg-card p-5 shadow-xs">
	<div class="divide-y">
		<div class="flex gap-4">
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

<section class="mt-6 flex flex-wrap items-start gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div class="grid flex-1 gap-1">
		<h2 class="font-medium">Intro tips</h2>
		<p class="text-sm text-muted-foreground">
			Short tips show the first time you open each page, until you close them. This brings them all back for you in this browser. Other
			staff can do the same from the Help Centre.
		</p>
	</div>
	<Button variant="outline" onclick={resetIntros}>Show intro tips again</Button>
</section>
