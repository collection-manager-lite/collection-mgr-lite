<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import ProfileFields from '#lib/components/profile-fields.svelte';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { withToast } from '#lib/forms.ts';
	import { roleLabel, WEEKDAYS } from '#lib/roster.ts';
	import Copy from '@lucide/svelte/icons/copy';
	import { toast } from 'svelte-sonner';

	let { data, form } = $props();
	let busy = $state(false);
	// svelte-ignore state_referenced_locally
	let notify = $state(data.roster.notify);
	// svelte-ignore state_referenced_locally
	let reminder = $state(data.roster.reminder);
	let made = $state<string | null>(null);
	// Without JavaScript the link comes back as the form result.
	const feedUrl = $derived(made ?? ((form as { feedUrl?: string } | null)?.feedUrl ?? null));
	const hour = (h: number) => `${String(h).padStart(2, '0')}:00`;
	const choices = $derived([
		{ value: 'off', label: 'Off', hint: 'No roster emails. You still see everything in the app.' },
		{ value: 'immediate', label: 'Straight away', hint: 'An email as soon as your duties change or a message arrives.' },
		{ value: 'daily', label: 'Daily summary', hint: `One email a day at ${hour(data.roster.digestHour)}, when there is news.` },
		{ value: 'weekly', label: 'Weekly summary', hint: `One email each ${WEEKDAYS[data.roster.digestDay]} at ${hour(data.roster.digestHour)}, when there is news.` }
	]);
	async function copy() {
		if (!feedUrl) return;
		await navigator.clipboard.writeText(feedUrl);
		toast.success('Link copied.');
	}
</script>

<PageHeader title="Profile" description={data.rosterOn || data.messagesOn ? 'How you appear to other staff, and how you hear about the roster.' : 'How you appear to other staff.'} helpTopic="your-profile" />

{#if !data.rosterOn && !data.messagesOn && data.profile.role === 'staff'}
	<p class="mb-6 max-w-2xl rounded-lg border bg-muted/40 p-4 text-sm">The roster and messages are switched off at the moment, so there is nothing else to see yet. An Admin can switch them on in Settings.</p>
{/if}

<div class="grid max-w-2xl gap-6">
	<form method="POST" action="?/save" enctype="multipart/form-data" use:enhance={withToast({ setBusy: (b) => (busy = b) })} class="grid gap-5 rounded-xl border bg-card p-5 shadow-xs">
		<ProfileFields profile={data.profile} idPrefix="me" maxUploadMb={data.maxUploadMb} />
		<div class="grid gap-4 sm:grid-cols-2">
			<div class="grid gap-2"><Label for="me-first">First name</Label><Input id="me-first" name="firstName" value={data.profile.firstName} required /></div>
			<div class="grid gap-2"><Label for="me-last">Last name</Label><Input id="me-last" name="lastName" value={data.profile.lastName} required /></div>
		</div>
		<div class="grid gap-1 text-sm">
			<p><span class="text-muted-foreground">Email:</span> {data.profile.email}</p>
			<p><span class="text-muted-foreground">Role:</span> {roleLabel(data.profile.role)}{data.user.canManageRoster && data.profile.role !== 'admin' ? ', manages the roster' : ''}</p>
			<p class="text-xs text-muted-foreground">Ask an Admin to change your email address or role.</p>
		</div>
		<div class="flex justify-end border-t pt-4"><Button type="submit" disabled={busy}>{busy ? 'Saving' : 'Save profile'}</Button></div>
	</form>

	{#if data.rosterOn || data.messagesOn}
	<form method="POST" action="?/rosterEmails" use:enhance={withToast()} class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<div>
			<h2 class="text-lg font-semibold">Roster emails</h2>
			<p class="text-sm text-muted-foreground">{data.rosterOn ? 'Emails when your duties are added, changed or cancelled' : 'Emails'}{data.user.canManageRoster ? ', and when roster messages arrive' : ', and when a roster manager replies to you'}.</p>
		</div>
		<fieldset class="grid gap-2">
			<legend class="sr-only">How often</legend>
			{#each choices as c (c.value)}
				<label class="flex cursor-pointer items-start gap-3 rounded-lg border p-3 has-checked:border-primary has-checked:bg-primary/5">
					<input type="radio" name="notify" value={c.value} bind:group={notify} class="mt-1" />
					<span><span class="block text-sm font-medium">{c.label}</span><span class="block text-xs text-muted-foreground">{c.hint}</span></span>
				</label>
			{/each}
		</fieldset>
		{#if data.rosterOn}
		<label class="flex items-start gap-3 text-sm">
			<Switch name="reminder" bind:checked={reminder} class="mt-0.5" />
			<span><span class="font-medium">Remind me the day before a duty</span><br /><span class="text-muted-foreground">An email at {hour(data.roster.reminderHour)} the day before.</span></span>
		</label>
		{:else if reminder}<input type="hidden" name="reminder" value="on" />
		{/if}
		<div class="flex justify-end border-t pt-4"><Button type="submit">Save roster emails</Button></div>
	</form>

	{/if}
	{#if data.rosterOn && data.roster.feedsAllowed}
		<section class="grid gap-3 rounded-xl border bg-card p-5 shadow-xs">
			<div>
				<h2 class="text-lg font-semibold">Calendar link</h2>
				<p class="text-sm text-muted-foreground">
					A private link that shows your duties in Google Calendar, Apple Calendar or Outlook. Paste it where your calendar asks to subscribe or add a calendar from a link (URL). Anyone with the link can see your duties, so keep it to yourself.
				</p>
			</div>
			{#if feedUrl}
				<div class="grid gap-2">
					<Label for="feed">Your calendar link (shown once; copy it now)</Label>
					<div class="flex gap-2"><Input id="feed" value={feedUrl} readonly onfocus={(e) => e.currentTarget.select()} /><Button variant="outline" onclick={copy}><Copy /> Copy</Button></div>
				</div>
			{:else if data.roster.hasFeed}
				<p class="text-sm">You have a calendar link. For safety it is only shown when made. Make a new one if you lost it; the old link then stops working.</p>
			{/if}
			<div class="flex flex-wrap justify-end gap-2">
				{#if data.roster.hasFeed || feedUrl}
					<form method="POST" action="?/feed" use:enhance={withToast({ onSuccess: () => (made = null) })}>
						<input type="hidden" name="stop" value="1" /><Button type="submit" variant="outline">Turn off link</Button>
					</form>
				{/if}
				<form method="POST" action="?/feed" use:enhance={withToast({ onSuccess: (d) => (made = (d?.feedUrl as string) ?? null) })}>
					<Button type="submit">{data.roster.hasFeed || feedUrl ? 'Make a new link' : 'Make my calendar link'}</Button>
				</form>
			</div>
		</section>
	{/if}
</div>
