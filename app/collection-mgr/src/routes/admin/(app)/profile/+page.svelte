<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import ProfileFields from '#lib/components/profile-fields.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	let busy = $state(false);
</script>

<PageHeader title="Profile" description="How you appear to other staff: your name, picture, job role and a short bio." helpTopic="your-profile" />

<form
	method="POST"
	action="?/save"
	enctype="multipart/form-data"
	use:enhance={withToast({ setBusy: (b) => (busy = b) })}
	class="grid max-w-2xl gap-5 rounded-xl border bg-card p-5 shadow-xs"
>
	<ProfileFields profile={data.profile} idPrefix="me" maxUploadMb={data.maxUploadMb} />
	<div class="grid gap-4 sm:grid-cols-2">
		<div class="grid gap-2"><Label for="me-first">First name</Label><Input id="me-first" name="firstName" value={data.profile.firstName} required /></div>
		<div class="grid gap-2"><Label for="me-last">Last name</Label><Input id="me-last" name="lastName" value={data.profile.lastName} required /></div>
	</div>
	<div class="grid gap-1 text-sm">
		<p><span class="text-muted-foreground">Email:</span> {data.profile.email}</p>
		<p><span class="text-muted-foreground">Role:</span> {data.profile.role === 'admin' ? 'Admin' : 'User'}</p>
		<p class="text-xs text-muted-foreground">Ask an Admin to change your email address or role.</p>
	</div>
	<div class="flex justify-end border-t pt-4"><Button type="submit" disabled={busy}>{busy ? 'Saving' : 'Save profile'}</Button></div>
</form>
