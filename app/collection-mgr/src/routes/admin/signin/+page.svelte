<script lang="ts">
	import { enhance } from '$app/forms';
	import { HelpButton } from '#lib/components/help/index.ts';
	import BrandMark from '#lib/components/layout/brand-mark.svelte';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';

	let { data, form } = $props();
	let busy = $state(false);
	let haveCode = $state(false);
	let typedEmail = $state('');
	const step = $derived(form?.step ?? (haveCode ? 'code' : data.step));
	const codeEmail = $derived(form?.email ?? (typedEmail || data.email));
	const action = (name: string) => `?/${name}${data.next !== '/admin' ? `&next=${encodeURIComponent(data.next)}` : ''}`;
</script>

<svelte:head><title>Sign in · {data.brand.appName}</title></svelte:head>

<div class="flex min-h-screen flex-col">
	<header class="flex h-16 items-center gap-3 bg-brand-header px-4 text-brand-header-fg sm:px-6">
		<BrandMark brand={data.brand} />
		<span class="leading-tight">
			<span class="block font-semibold">{data.brand.orgName}</span>
			<span class="block text-xs opacity-85">Collection Manager Lite</span>
		</span>
	</header>
	<main class="flex flex-1 items-start justify-center px-4 py-12 sm:items-center">
		<div class="w-full max-w-sm rounded-xl border bg-card p-6 shadow-xs">
			<div class="mb-5 flex items-start justify-between gap-3">
				<div>
					<h1 class="text-xl font-semibold">Sign in</h1>
					<p class="mt-1 text-sm text-muted-foreground">
						{step === 'email' ? 'We will email you a one time code. There is no password.' : `Enter the code for ${codeEmail}.`}
					</p>
				</div>
				<HelpButton helpTopic="signing-in" />
			</div>

			{#if data.welcome && !form}<Alert variant="success" class="mb-4">Setup is complete. Sign in to start using the app.</Alert>{/if}
			{#if form?.error}<Alert variant="destructive" class="mb-4">{form.error}</Alert>{/if}

			{#if data.demo && step === 'email'}
				<!-- Demo server only (ADR 0016): one button sign in to the shared demo account. -->
				<form
					method="POST"
					action={action('demo')}
					class="mb-5 grid gap-2 border-b pb-5"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					<Button type="submit" disabled={busy}>{busy ? 'Signing in...' : 'Try the demo'}</Button>
					<div class="flex items-center justify-between gap-3">
						<p class="text-xs text-muted-foreground">No account needed. Everyone shares one demo account and it resets every night.</p>
						<HelpButton helpTopic="demo" />
					</div>
				</form>
			{/if}

			{#if step === 'email'}
				<form
					method="POST"
					action={action('send')}
					class="grid gap-4"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					<div class="grid gap-2">
						<Label for="email">Email address</Label>
						<Input id="email" name="email" type="email" autocomplete="email" required value={form?.email ?? data.email} oninput={(e) => (typedEmail = e.currentTarget.value)} />
					</div>
					<Button type="submit" variant={data.demo ? 'outline' : 'default'} disabled={busy}>{busy ? 'Sending...' : 'Email me a code'}</Button>
					<button
						type="button"
						class="text-sm text-primary hover:underline"
						onclick={() => {
							const el = document.getElementById('email') as HTMLInputElement | null;
							if (el && !el.reportValidity()) return;
							typedEmail = el?.value ?? typedEmail;
							haveCode = true;
						}}>I already have a code</button
					>
				</form>
			{:else}
				<form
					method="POST"
					action={action('verify')}
					class="grid gap-4"
					use:enhance={() => {
						busy = true;
						return async ({ update }) => {
							await update({ reset: false });
							busy = false;
						};
					}}
				>
					<input type="hidden" name="email" value={codeEmail} />
					<div class="grid gap-2">
						<Label for="code">Sign in code</Label>
						<Input
							id="code"
							name="code"
							inputmode="numeric"
							autocomplete="one-time-code"
							pattern="[0-9 ]*"
							maxlength={7}
							required
							class="text-center font-mono text-xl tracking-[0.4em]"
						/>
						<p class="text-xs text-muted-foreground">
							If an account exists for this address, the code is on its way. It expires in {data.minutes} minutes.
						</p>
					</div>
					<Button type="submit" disabled={busy}>{busy ? 'Checking...' : 'Sign in'}</Button>
					<a href="/admin/signin" class="text-center text-sm text-primary hover:underline">Use a different email or get a new code</a>
				</form>
			{/if}
		</div>
	</main>
</div>
