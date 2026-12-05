<script lang="ts">
	import { BIO_MAX, JOB_ROLE_MAX } from '#lib/avatar.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import UserAvatar from '#lib/components/user-avatar.svelte';
	import ImageUp from '@lucide/svelte/icons/image-up';
	import Trash2 from '@lucide/svelte/icons/trash-2';

	type P = { id: string; firstName: string; lastName: string; image: string | null; jobRole: string | null; bio: string | null };
	/** Picture, job role and bio fields, shared by the Profile page and Admin, Users. Field names: avatar, removeAvatar, jobRole, bio. */
	let { profile, idPrefix = 'p', maxUploadMb }: { profile: P; idPrefix?: string; maxUploadMb: number } = $props();

	let fileInput = $state<HTMLInputElement | null>(null);
	let preview = $state<string | null>(null);
	let remove = $state(false);
	let bio = $state('');
	// Start again from the saved profile whenever it loads (after a save, or for another person).
	$effect.pre(() => {
		const p = profile;
		bio = p.bio ?? '';
		preview = null;
		remove = false;
		if (fileInput) fileInput.value = '';
	});

	function picked(e: Event) {
		const f = (e.currentTarget as HTMLInputElement).files?.[0];
		if (preview) URL.revokeObjectURL(preview);
		preview = f ? URL.createObjectURL(f) : null;
		if (f) remove = false;
	}
	function clearPicture() {
		if (fileInput) fileInput.value = '';
		if (preview) URL.revokeObjectURL(preview);
		preview = null;
		remove = true;
	}
	const shownSrc = $derived(preview ?? (remove ? null : undefined));
	const hasPicture = $derived(!!preview || (!!profile.image && !remove));
</script>

<div class="grid gap-2">
	<Label for="{idPrefix}-avatar">Profile picture</Label>
	<div class="flex items-center gap-4">
		<UserAvatar user={profile} src={shownSrc} class="size-20 text-xl" />
		<div class="flex flex-wrap gap-2">
			<Button type="button" variant="outline" size="sm" onclick={() => fileInput?.click()}>
				<ImageUp /> {hasPicture ? 'Change picture' : 'Add picture'}
			</Button>
			{#if hasPicture}
				<Button type="button" variant="ghost" size="sm" onclick={clearPicture}><Trash2 /> Remove</Button>
			{/if}
		</div>
	</div>
	<input bind:this={fileInput} id="{idPrefix}-avatar" name="avatar" type="file" accept="image/*" class="sr-only" onchange={picked} />
	{#if remove}<input type="hidden" name="removeAvatar" value="on" />{/if}
	<p class="text-xs text-muted-foreground">
		A JPEG, PNG or WebP photo up to {maxUploadMb} MB. It is cropped to a square around the face or main subject. Without one, initials show
		instead. Only signed in staff can see it.
	</p>
</div>

<div class="grid gap-2">
	<Label for="{idPrefix}-jobRole">Job role</Label>
	<Input id="{idPrefix}-jobRole" name="jobRole" value={profile.jobRole ?? ''} maxlength={JOB_ROLE_MAX} placeholder="For example Volunteer guide or Collections officer" />
	<p class="text-xs text-muted-foreground">What this person does here. It does not change what they can do in the app; that is the Admin, User or Staff role.</p>
</div>

<div class="grid gap-2">
	<Label for="{idPrefix}-bio">Bio</Label>
	<Textarea id="{idPrefix}-bio" name="bio" bind:value={bio} rows={5} maxlength={BIO_MAX} placeholder="A few sentences about their background, interests or areas of knowledge." />
	<p class="text-xs text-muted-foreground">Plain text, seen by staff only. {bio.length} of {BIO_MAX} characters.</p>
</div>
