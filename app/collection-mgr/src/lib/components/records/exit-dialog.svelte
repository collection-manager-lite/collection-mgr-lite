<script lang="ts">
	import DatePicker from '#lib/components/date-picker.svelte';
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { Button } from '#lib/components/ui/button/index.ts';
	import * as Dialog from '#lib/components/ui/dialog/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';

	/** Start an exit for one or more objects. `action` is the page holding ?/startExit. */
	let {
		open = $bindable(false),
		ids,
		reasons,
		action = '',
		defaultReasonId = null,
		defaultParty = '',
		ondone
	}: {
		open?: boolean;
		ids: number[];
		reasons: { id: number; label: string; active: boolean }[];
		action?: string;
		defaultReasonId?: number | null;
		defaultParty?: string;
		ondone?: () => void;
	} = $props();
	let busy = $state(false);
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>Start an exit {ids.length === 1 ? '' : `for ${ids.length} objects`}</Dialog.Title>
			<Dialog.Description>
				Record why the object is leaving and where it is going. It stays in the collection until you press Complete exit, once it has
				actually left. Parts of an assembly go with it.
			</Dialog.Description>
		</Dialog.Header>
		<form
			method="POST"
			action="{action}?/startExit"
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
				<Label for="exit-reason">Reason</Label>
				<NativeSelect class="w-full" id="exit-reason" name="reasonId" required value={defaultReasonId ? String(defaultReasonId) : ''}>
					<option value="" disabled>Choose a reason</option>
					{#each reasons.filter((r) => r.active) as r (r.id)}<option value={String(r.id)}>{r.label}</option>{/each}
				</NativeSelect>
				<p class="text-xs text-muted-foreground">Admins can change this list in Settings, Pick lists (Exit reasons).</p>
			</div>
			<div class="grid gap-2">
				<Label for="exit-party">Going to</Label>
				<Input id="exit-party" name="partyName" value={defaultParty} placeholder="Person or organisation, for example the owner or another museum" />
			</div>
			<div class="grid gap-4 sm:grid-cols-2">
				<div class="grid gap-2">
					<Label for="exit-date">Date it leaves</Label>
					<DatePicker id="exit-date" name="exitDate" {...page.data.dates} />
				</div>
				<div class="grid gap-2">
					<Label for="exit-auth">Authorised by</Label>
					<Input id="exit-auth" name="authorisedBy" placeholder="For example: committee, 2026-12-01" />
				</div>
			</div>
			<div class="grid gap-2">
				<Label for="exit-note">Note</Label>
				<Textarea id="exit-note" name="note" rows={3} placeholder="Method of disposal, receipt number, condition when it left" />
				<p class="text-xs text-muted-foreground">Staff only. Never shown on the website.</p>
			</div>
			<Dialog.Footer><Button type="submit" disabled={busy}>Start exit</Button></Dialog.Footer>
		</form>
	</Dialog.Content>
</Dialog.Root>
