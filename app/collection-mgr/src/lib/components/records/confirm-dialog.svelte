<script lang="ts">
	/**
	 * Asks before a bulk action runs, then posts the selected ids to a form
	 * action. Used for actions that need no other input, such as retiring or
	 * restoring a selection.
	 */
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { withToast } from '#lib/forms.ts';

	let {
		open = $bindable(false),
		ids,
		action,
		title,
		description,
		confirm,
		destructive = false,
		ondone
	}: {
		open?: boolean;
		ids: number[];
		/** The form action, for example "?/bulkRetire". */
		action: string;
		title: string;
		description: string;
		/** The confirm button's words, for example "Retire 3 stories". */
		confirm: string;
		destructive?: boolean;
		ondone?: () => void;
	} = $props();
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>{title}</Dialog.Title>
			<Dialog.Description>{description}</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			{action}
			use:enhance={withToast({
				setBusy: (b) => (busy = b),
				onSuccess: () => {
					open = false;
					ondone?.();
				}
			})}
		>
			{#each ids as id (id)}<input type="hidden" name="ids" value={id} />{/each}
			<Dialog.Footer>
				<Button type="button" variant="outline" onclick={() => (open = false)}>Cancel</Button>
				<Button type="submit" variant={destructive ? 'destructive' : 'default'} disabled={busy}>{confirm}</Button>
			</Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
