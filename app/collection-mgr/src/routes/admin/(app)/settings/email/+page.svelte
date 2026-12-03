<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { formatDateTime } from '#lib/format.ts';
	import { withToast } from '#lib/forms.ts';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { data } = $props();
	let busy = $state(false);
	let formEl = $state<HTMLFormElement | null>(null);
	const e = $derived(data.email);
</script>

<PageHeader
	title="Email"
	description="Sign in codes and invitations are sent through your mail server. If email stops working, nobody can sign in, so send a test after every change."
	helpTopic="settings-email"
/>

<form
	bind:this={formEl}
	method="POST"
	action="?/save"
	use:enhance={withToast({ setBusy: (v) => (busy = v) })}
	class="grid gap-5 rounded-xl border bg-card p-5 shadow-xs"
>
	{#if data.emailLogOnly && !e.host}
		<Alert>Log only email is on. Sign in codes and other emails are written to the server log instead of being sent. Add mail server details to send real email.</Alert>
	{:else if e.lastTestAt}
		{#if e.lastTestOk}
			<Alert variant="success"><CircleCheck />Last test email delivered on {formatDateTime(e.lastTestAt, data.dateFormat, data.timeZone)}.</Alert>
		{:else}
			<Alert variant="warning"><TriangleAlert /><span>Last test on {formatDateTime(e.lastTestAt, data.dateFormat, data.timeZone)} failed: {e.lastTestError}</span></Alert>
		{/if}
	{:else if !e.host}
		<Alert variant="warning"><TriangleAlert />Email is not set up yet, so nobody can receive sign in codes or invitations.</Alert>
	{/if}

	<div class="grid gap-4 md:grid-cols-3">
		<div class="grid gap-2"><Label for="host">Mail server (SMTP host)</Label><Input id="host" name="host" value={e.host} placeholder="smtp.example.org" /></div>
		<div class="grid gap-2"><Label for="port">Port</Label><Input id="port" name="port" type="number" value={e.port} /></div>
		<div class="grid gap-2">
			<Label for="security">Security</Label>
			<NativeSelect class="w-full" id="security" name="security" value={e.security}>
				<option value="starttls">STARTTLS</option>
				<option value="ssl">SSL/TLS</option>
				<option value="none">None (not recommended)</option>
			</NativeSelect>
		</div>
		<div class="grid gap-2"><Label for="username">Username</Label><Input id="username" name="username" value={e.username} autocomplete="off" /></div>
		<div class="grid gap-2">
			<Label for="password">Password</Label>
			<Input id="password" name="password" type="password" autocomplete="new-password" placeholder={e.hasPassword ? 'Saved. Type to replace.' : ''} />
			<p class="text-xs text-muted-foreground">Stored encrypted and never shown again.</p>
		</div>
	</div>
	<div class="grid gap-4 border-t pt-4 md:grid-cols-2">
		<div class="grid gap-2"><Label for="fromName">From name</Label><Input id="fromName" name="fromName" value={e.fromName} /></div>
		<div class="grid gap-2"><Label for="fromAddress">From address</Label><Input id="fromAddress" name="fromAddress" type="email" value={e.fromAddress} /></div>
	</div>
	<div class="grid gap-2 border-t pt-4">
		<Label for="testTo">Send a test email to</Label>
		<div class="flex flex-col gap-2 sm:flex-row">
			<Input id="testTo" name="testTo" type="email" value={data.testTo} />
			<Button type="submit" variant="outline" formaction="?/test" disabled={busy}>Send test email</Button>
		</div>
		<p class="text-xs text-muted-foreground">The test uses the details on screen, so you can check them before saving.</p>
	</div>
	<div class="flex justify-end gap-2 border-t pt-4">
		<Button variant="outline" onclick={() => formEl?.reset()}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save email settings</Button>
	</div>
</form>

<div class="mt-6 rounded-xl border bg-card p-5 shadow-xs">
	<h2 class="font-semibold">Locked out?</h2>
	<p class="mt-2 text-sm text-muted-foreground">
		If email breaks and no Admin can sign in, whoever runs the server can print a one time Admin sign in code with a command inside
		the container. See Help, <a href="/admin/help/recovering-access" class="text-primary underline">Recovering access</a>.
	</p>
</div>
