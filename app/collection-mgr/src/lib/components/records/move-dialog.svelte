<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';
	import LocationSelect from './location-select.svelte';

	type Loc = { id: number; code: string; name: string; depth: number };
	let {
		open = $bindable(false),
		ids,
		locations,
		action = '',
		ondone
	}: { open?: boolean; ids: number[]; locations: Loc[]; action?: string; ondone?: () => void } = $props();
	let to = $state('');
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Move {ids.length === 1 ? 'this object' : `${ids.length} objects`}</Dialog.Title>
			<Dialog.Description>The move is saved in each object's location history with your name and the time.</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			action="{action}?/move"
			use:enhance={withToast({
				setBusy: (b) => (busy = b),
				onSuccess: () => {
					open = false;
					to = '';
					ondone?.();
				}
			})}
			class="grid gap-4"
		>
			{#each ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
			<div class="grid gap-2">
				<Label for="move-to">Move to</Label>
				<LocationSelect id="move-to" locations={locations.filter((l) => !(l as { onLoan?: boolean }).onLoan)} bind:value={to} placeholder="Choose a location" required />
				<p class="text-xs text-muted-foreground">Missing a location? Ask an Admin to add it in Locations.</p>
			</div>
			<div class="grid gap-2">
				<Label for="move-reason">Reason (optional)</Label>
				<Input id="move-reason" name="reason" placeholder="For example: Schools week display" />
			</div>
			<label class="flex items-start gap-3 text-sm">
				<Switch name="includeParts" checked class="mt-0.5" />
				<span>Also move their parts (for objects made of several parts)</span>
			</label>
			<Dialog.Footer>
				<Button type="submit" disabled={busy || !to}>Move</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
