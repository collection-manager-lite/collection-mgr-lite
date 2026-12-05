<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	let on = $state(data.messagesOn);
	$effect(() => {
		on = data.messagesOn;
	});
</script>

<PageHeader title="Messages" description="In-app messages from staff to the roster managers." helpTopic="settings-messages" />

<form method="POST" action="?/toggle" use:enhance={withToast()} class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
	<div class="flex gap-4">
		<Switch id="messages" name="messages" bind:checked={on} class="mt-0.5" />
		<div class="grid flex-1 gap-1">
			<Label for="messages">Messages <Badge variant={on ? 'success' : 'secondary'}>{on ? 'On' : 'Off'}</Badge></Label>
			<p class="text-sm text-muted-foreground">
				Lets anyone write to the roster managers (Admins and people with the Manage Roster tick in Users), such as to report sick or ask for a change. Adds Messages to the menu.
				Works with the roster on or off. While it is off, Messages is hidden and nothing is deleted.
			</p>
			{#if on && !data.rosterOn}
				<p class="text-sm text-muted-foreground">The roster is switched off, so messages go to the roster managers but there is no roster to link them to.</p>
			{/if}
		</div>
	</div>
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" onclick={() => (on = data.messagesOn)}>Cancel</Button>
		<Button type="submit">Save</Button>
	</div>
</form>
