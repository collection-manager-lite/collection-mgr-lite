<script lang="ts">
	import { page } from '$app/state';
	import { enhance } from '$app/forms';
	import { HelpButton } from '#lib/components/help/index.ts';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import CircleCheck from '@lucide/svelte/icons/circle-check';

	let { data, form } = $props();

	const steps = ['Organisation', 'First Admin', 'Email', 'Finish'];
	let step = $state(0);
	let busy = $state(false);
	let testOk = $state(false);

	let v = $state({
		setupCode: '',
		orgName: '',
		firstName: '',
		lastName: '',
		email: '',
		host: '',
		port: 587,
		security: 'starttls',
		username: '',
		password: '',
		fromName: '',
		fromAddress: '',
		skipEmail: false
	});

	// Any change to the mail settings means the test must be sent again.
	$effect(() => {
		void [v.host, v.port, v.security, v.username, v.password, v.fromAddress];
		testOk = false;
	});
	$effect(() => {
		if (form?.action === 'test' && form && 'testOk' in form && form.testOk) testOk = true;
	});

	// Log only mode with no mail server entered: finishing needs no test email.
	const logOnly = $derived(data.emailLogOnly && !v.host.trim());

	const canNext = $derived(
		step === 0
			? v.orgName.trim() && (!data.needsCode || v.setupCode.trim())
			: step === 1
				? v.firstName.trim() && v.lastName.trim() && /.+@.+\..+/.test(v.email)
				: true
	);
</script>

<svelte:head><title>Set up · {page.data.brand?.appName || 'Collection Mgr - Lite'}</title></svelte:head>

<div class="min-h-screen px-4 py-10">
	<div class="mx-auto max-w-xl">
		<div class="mb-6 flex items-start justify-between gap-3">
			<div>
				<p class="text-sm font-medium text-primary">Collection Manager Lite</p>
				<h1 class="mt-1 text-2xl font-semibold">Set up your collection</h1>
				<p class="mt-1 text-sm text-muted-foreground">Four short steps. You can change all of this later in Settings.</p>
			</div>
			<HelpButton helpTopic="first-run-setup" />
		</div>

		<ol class="mb-6 grid grid-cols-4 gap-2 text-xs" aria-label="Setup steps">
			{#each steps as s, i (s)}
				<li class="flex flex-col gap-1.5">
					<span class="h-1.5 rounded-full {i <= step ? 'bg-primary' : 'bg-border'}"></span>
					<span class={i === step ? 'font-semibold' : 'text-muted-foreground'} aria-current={i === step ? 'step' : undefined}>{s}</span>
				</li>
			{/each}
		</ol>

		<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
		<form
			method="POST"
			action="?/finish"
			class="rounded-xl border bg-card p-6 shadow-xs"
			onkeydown={(e) => {
				if (e.key === 'Enter' && (e.target as HTMLElement).tagName === 'INPUT') {
					e.preventDefault();
					if (step < 3 && canNext) step += 1;
				}
			}}
			use:enhance={() => {
				busy = true;
				return async ({ update }) => {
					await update({ reset: false });
					busy = false;
				};
			}}
		>
			{#if form?.error}<Alert variant="destructive" class="mb-4">{form.error}</Alert>{/if}

			<!-- All steps stay in the form so nothing is lost when moving between them. -->
			<div class="grid gap-4" hidden={step !== 0}>
				<h2 class="text-lg font-semibold">Your organisation</h2>
				{#if data.needsCode}
					<div class="grid gap-2">
						<Label for="setupCode">Setup code</Label>
						<Input id="setupCode" name="setupCode" bind:value={v.setupCode} autocomplete="off" class="font-mono uppercase" />
						<p class="text-xs text-muted-foreground">
							Printed in the server log when the app first started. Whoever installed the app can find it with
							<code>docker logs</code>.
						</p>
					</div>
				{/if}
				<div class="grid gap-2">
					<Label for="orgName">Organisation name</Label>
					<Input id="orgName" name="orgName" bind:value={v.orgName} placeholder="For example Riverbend Shire Museum" />
					<p class="text-xs text-muted-foreground">Shown in the header and, later, on your public website.</p>
				</div>
			</div>

			<div class="grid gap-4" hidden={step !== 1}>
				<h2 class="text-lg font-semibold">First Admin</h2>
				<p class="text-sm text-muted-foreground">This is you. Admins can change settings and add other users.</p>
				<div class="grid gap-4 sm:grid-cols-2">
					<div class="grid gap-2">
						<Label for="firstName">First name</Label>
						<Input id="firstName" name="firstName" bind:value={v.firstName} autocomplete="given-name" />
					</div>
					<div class="grid gap-2">
						<Label for="lastName">Last name</Label>
						<Input id="lastName" name="lastName" bind:value={v.lastName} autocomplete="family-name" />
					</div>
				</div>
				<div class="grid gap-2">
					<Label for="email">Email address</Label>
					<Input id="email" name="email" type="email" bind:value={v.email} autocomplete="email" />
					<p class="text-xs text-muted-foreground">You sign in with this address. We email you a code each time.</p>
				</div>
			</div>

			<div class="grid gap-4" hidden={step !== 2}>
				<h2 class="text-lg font-semibold">Email</h2>
				<p class="text-sm text-muted-foreground">
					Sign in codes and invitations are sent through your mail server. Your IT provider or email host can give you these
					details.
				</p>
				{#if data.emailLogOnly}
					<Alert>
						Log only email is on, so you can leave these blank. Sign in codes and other emails are written to the server log instead
						of being sent. Whoever installed the app can read them with <code>docker compose logs</code>.
					</Alert>
				{/if}
				<div class="grid gap-4 sm:grid-cols-[1fr_7rem]">
					<div class="grid gap-2">
						<Label for="host">Mail server (SMTP host)</Label>
						<Input id="host" name="host" bind:value={v.host} placeholder="smtp.example.org" />
					</div>
					<div class="grid gap-2">
						<Label for="port">Port</Label>
						<Input id="port" name="port" type="number" bind:value={v.port} />
					</div>
				</div>
				<div class="grid gap-2">
					<Label for="security">Security</Label>
					<NativeSelect class="w-full" id="security" name="security" bind:value={v.security}>
						<option value="starttls">STARTTLS (usually port 587)</option>
						<option value="ssl">SSL/TLS (usually port 465)</option>
						<option value="none">None (not recommended)</option>
					</NativeSelect>
				</div>
				<div class="grid gap-4 sm:grid-cols-2">
					<div class="grid gap-2">
						<Label for="username">Username</Label>
						<Input id="username" name="username" bind:value={v.username} autocomplete="off" />
					</div>
					<div class="grid gap-2">
						<Label for="password">Password</Label>
						<Input id="password" name="password" type="password" bind:value={v.password} autocomplete="new-password" />
					</div>
				</div>
				<div class="grid gap-4 sm:grid-cols-2">
					<div class="grid gap-2">
						<Label for="fromName">From name</Label>
						<Input id="fromName" name="fromName" bind:value={v.fromName} placeholder={v.orgName} />
					</div>
					<div class="grid gap-2">
						<Label for="fromAddress">From address</Label>
						<Input id="fromAddress" name="fromAddress" type="email" bind:value={v.fromAddress} placeholder="collections@example.org" />
					</div>
				</div>
				<div class="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-3">
					<Button type="submit" variant="outline" formaction="?/test" disabled={busy || !v.host || !v.fromAddress}>
						Send test email to {v.email || 'me'}
					</Button>
					{#if testOk}
						<span class="flex items-center gap-1.5 text-sm text-success"><CircleCheck class="size-4" /> {form && 'message' in form ? form.message : 'Test sent.'}</span>
					{/if}
				</div>
			</div>

			<div class="grid gap-3" hidden={step !== 3}>
				<h2 class="text-lg font-semibold">Ready to finish</h2>
				<dl class="grid grid-cols-[8rem_1fr] gap-y-1.5 text-sm">
					<dt class="text-muted-foreground">Organisation</dt>
					<dd>{v.orgName}</dd>
					<dt class="text-muted-foreground">First Admin</dt>
					<dd>{v.firstName} {v.lastName}, {v.email}</dd>
					<dt class="text-muted-foreground">Email</dt>
					<dd>{testOk ? `Working (${v.host})` : logOnly ? 'Log only (emails are written to the server log)' : 'Not tested yet'}</dd>
				</dl>
				{#if !testOk && !logOnly}
					<label class="flex items-start gap-2 rounded-lg bg-warning-bg p-3 text-sm text-warning">
						<input type="checkbox" name="skipEmail" bind:checked={v.skipEmail} class="mt-0.5" />
						<span
							>Finish without working email. You will need the recovery command to sign in until email is set up. See the help topic
							"Recovering access".</span
						>
					</label>
				{/if}
				<p class="text-sm text-muted-foreground">After you finish, sign in with your email address. We will send you a code.</p>
			</div>

			<input type="hidden" name="testOk" value={testOk ? '1' : ''} />

			<div class="mt-6 flex items-center justify-between gap-3 border-t pt-4">
				<Button variant="ghost" onclick={() => (step = Math.max(0, step - 1))} disabled={step === 0}>Back</Button>
				{#if step < 3}
					<Button onclick={() => (step += 1)} disabled={!canNext}>Next</Button>
				{:else}
					<Button type="submit" disabled={busy || (!testOk && !v.skipEmail && !logOnly)}>{busy ? 'Finishing...' : 'Finish setup'}</Button>
				{/if}
			</div>
		</form>
	</div>
</div>
