<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	// svelte-ignore state_referenced_locally
	let f = $state(structuredClone(data.loans));
	$effect(() => {
		f = structuredClone(data.loans);
	});
	let busy = $state(false);
	const hint = 'text-xs text-muted-foreground';
</script>

<PageHeader
	title="Loans"
	description="Starting values for loans in and out: when a loan counts as due soon, the weekly reminder, the credit line for borrowed objects and the printed loan agreement."
	helpTopic="settings-loans"
/>

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Due dates and reminders</h2>
		<div class="grid gap-2 sm:max-w-xs">
			<Label for="dueSoonDays">Due soon (days)</Label>
			<Input id="dueSoonDays" name="dueSoonDays" type="number" min={1} max={365} bind:value={f.dueSoonDays} required />
			<p class={hint}>A loan that is Out or In is flagged Due soon this many days before its due back date, and Overdue after it.</p>
		</div>
		<div class="flex gap-4">
			<Switch id="includeInReminder" name="includeInReminder" bind:checked={f.includeInReminder} class="mt-0.5" />
			<div class="grid gap-1">
				<Label for="includeInReminder">List loans in the weekly reminder email</Label>
				<p class="text-sm text-muted-foreground">Adds loans due soon or overdue to the weekly email to Admins. The email itself, with its day and hour, is switched on in Settings, Features.</p>
			</div>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Borrowed objects</h2>
		<div class="grid gap-2">
			<Label for="creditLineTemplate">Credit line for a new loan in</Label>
			<Input id="creditLineTemplate" name="creditLineTemplate" bind:value={f.creditLineTemplate} maxlength={300} />
			<p class={hint}>Write <code class="rounded bg-muted px-1">{'{lender}'}</code> where the lender's name goes. Each loan can change its own credit line. Public borrowed objects show it on the website.</p>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Loan agreement</h2>
		<div class="grid gap-2">
			<Label for="agreementTitle">Heading</Label>
			<Input id="agreementTitle" name="agreementTitle" bind:value={f.agreementTitle} maxlength={120} required />
		</div>
		<div class="grid gap-2">
			<Label for="agreementTerms">Standard terms</Label>
			<Textarea id="agreementTerms" name="agreementTerms" bind:value={f.agreementTerms} rows={12} />
			<p class={hint}>Printed on every loan agreement, under the loan's own conditions. Plain text; start a line with a number for a numbered list, and leave a blank line between paragraphs. Have your own terms checked before you rely on them.</p>
		</div>
	</section>

	<div class="flex justify-end gap-2">
		<Button variant="outline" onclick={() => (f = structuredClone(data.loans))}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save loan settings</Button>
	</div>
</form>
