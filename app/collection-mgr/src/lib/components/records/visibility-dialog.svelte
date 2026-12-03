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
		ondone
	}: { open?: boolean; ids: number[]; reasons: { id: number; label: string; active: boolean }[]; action?: string; ondone?: () => void } = $props();
	let vis = $state('private');
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Change visibility</Dialog.Title>
			<Dialog.Description>
				Public objects can appear on the website and API once those are switched on. Private and Restricted stay staff only.
			</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			action="{action}?/visibility"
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
				<Label for="vis">Visibility for {ids.length} {ids.length === 1 ? 'object' : 'objects'}</Label>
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
			<Dialog.Footer><Button type="submit" disabled={busy}>Save</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
