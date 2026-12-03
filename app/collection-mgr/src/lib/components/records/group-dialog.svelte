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
		groups,
		action = '',
		ondone
	}: { open?: boolean; ids: number[]; groups: { id: number; name: string }[]; action?: string; ondone?: () => void } = $props();
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Add to a collection group</Dialog.Title>
			<Dialog.Description>Groups hold objects that arrived together, such as a donated pottery collection. Parts go with their whole. Add new groups in Collections.</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			action="{action}?/group"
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
				<Label for="group-id">Group</Label>
				<NativeSelect class="w-full" id="group-id" name="groupId">
					<option value="">No group (remove from group)</option>
					{#each groups as g (g.id)}<option value={String(g.id)}>{g.name}</option>{/each}
				</NativeSelect>
			</div>
			<Dialog.Footer><Button type="submit" disabled={busy}>Save</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
