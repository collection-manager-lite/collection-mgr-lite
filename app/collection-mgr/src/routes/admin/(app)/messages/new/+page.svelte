<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { toast } from 'svelte-sonner';

	let { data } = $props();
	let busy = $state(false);
</script>

<PageHeader title="New message" description="Your message goes to the roster managers. Only you and they can read it." helpTopic="roster-messages" />

<form
	method="POST"
	use:enhance={() => {
		busy = true;
		return async ({ result, update }) => {
			busy = false;
			if (result.type === 'failure') toast.error((result.data as { error?: string })?.error ?? 'That did not work.');
			else await update();
		};
	}}
	class="grid max-w-2xl gap-4 rounded-xl border bg-card p-5 shadow-xs"
>
	<p class="text-sm text-muted-foreground">To: Roster managers ({data.managerCount} {data.managerCount === 1 ? 'person' : 'people'})</p>
	<div class="grid gap-2">
		<Label for="m-subject">Subject</Label>
		<Input id="m-subject" name="subject" value={data.subject} required maxlength={150} placeholder="For example: Can I swap Saturday for Sunday?" />
	</div>
	<div class="grid gap-2">
		<Label for="m-body">Message</Label>
		<Textarea id="m-body" name="body" required rows={6} maxlength={4000} placeholder="Say what you need. For time away, you can also mark it on the Unavailable page." />
	</div>
	<p class="text-xs text-muted-foreground">Files cannot be attached. Hand in forms such as sick leave forms the usual way.</p>
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" href="/admin/messages">Cancel</Button>
		<Button type="submit" disabled={busy}>Send</Button>
	</div>
</form>
