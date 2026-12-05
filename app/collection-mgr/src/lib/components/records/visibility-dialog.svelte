<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { withToast } from '#lib/forms.ts';

	let {
		open = $bindable(false),
		ids,
		reasons,
		action = '',
		name = 'visibility',
		noun = ['object', 'objects'],
		description = 'Public objects can appear on the website and API once those are switched on. Private and Restricted stay staff only.',
		ondone
	}: {
		open?: boolean;
		ids: number[];
		reasons: { id: number; label: string; active: boolean }[];
		action?: string;
		/** The form action to post to, without the "?/". */
		name?: string;
		/** Singular and plural, for example ['story', 'stories']. */
		noun?: [string, string];
		description?: string;
		ondone?: () => void;
	} = $props();
	const label = $derived(`${ids.length} ${ids.length === 1 ? noun[0] : noun[1]}`);
	let vis = $state('private');
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Change visibility</Dialog.Title>
			<Dialog.Description>{description}</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			action="{action}?/{name}"
			use:enhance={withToast({
				setBusy: (b) => (busy = b),
				onSuccess: () => {
					open = false;
					ondone?.();
				}
			})}
			class="grid gap-4"
		>
			{#each ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
			<div class="grid gap-2">
				<Label for="vis">Visibility for {label}</Label>
				<NativeSelect class="w-full" id="vis" name="visibility" bind:value={vis}>
					<option value="public">Public</option>
					<option value="private">Private (staff only)</option>
					<option value="restricted">Restricted (staff only, with a warning)</option>
				</NativeSelect>
			</div>
			{#if vis === 'restricted'}
				<div class="grid gap-2">
					<Label for="vis-reason">Reason</Label>
					<NativeSelect class="w-full" id="vis-reason" name="restrictedReasonId" required>
						{#each reasons.filter((r) => r.active) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
					</NativeSelect>
				</div>
			{/if}
			<Dialog.Footer><Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button><Button type="submit" disabled={busy}>Change {label}</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
