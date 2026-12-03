<script lang="ts">
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';

	/** Approve or decline objects waiting in Object entry. `action` is the page holding ?/approve and ?/decline. */
	let { open = $bindable(false), ids, action = '', ondone }: { open?: boolean; ids: number[]; action?: string; ondone?: () => void } = $props();
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Decide {ids.length === 1 ? 'on this object' : `on ${ids.length} objects`}</Dialog.Title>
			<Dialog.Description>
				Approve to keep it: it moves to Accessioning to get an accession number. Decline to give it back: it waits to be returned to its
				owner.
			</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			action="{action}?/approve"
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
				<Label for="decision-note">Note (optional)</Label>
				<Textarea id="decision-note" name="note" rows={3} placeholder="For example: approved at the committee meeting on 2026-12-01" />
				<p class="text-xs text-muted-foreground">Saved in the object's history, so others know why.</p>
			</div>
			<Dialog.Footer class="gap-2">
				<Button type="submit" variant="outline" formaction="{action}?/decline" disabled={busy}>Decline</Button>
				<Button type="submit" disabled={busy}>Approve</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
