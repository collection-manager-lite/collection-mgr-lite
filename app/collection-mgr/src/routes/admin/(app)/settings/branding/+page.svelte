<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { checkBrand, darkVariant, isHexColour, readableOn } from '#lib/branding.ts';
	import { Alert } from '#lib/components/ui/alert/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';
	import CircleCheck from '@lucide/svelte/icons/circle-check';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';

	let { data } = $props();
	// Local copy for editing; the $effect below resets it after each save.
	// svelte-ignore state_referenced_locally
	let b = $state(structuredClone(data.branding));
	let busy = $state(false);
	$effect(() => {
		b = structuredClone(data.branding);
	});

	const header = $derived(isHexColour(b.headerColour) ? b.headerColour : '#1E4D5C');
	const accent = $derived(isHexColour(b.accentColour) ? b.accentColour : '#1D6A85');
	const check = $derived(checkBrand(header, accent));
	const darkAccent = $derived(darkVariant(accent));
</script>

<PageHeader
	title="Branding"
	description="One set of branding for the staff app and the public website. The preview updates as you type."
	helpTopic="settings-branding"
/>

<form
	method="POST"
	action="?/save"
	enctype="multipart/form-data"
	use:enhance={withToast({ setBusy: (v) => (busy = v) })}
	class="grid gap-6 rounded-xl border bg-card p-5 shadow-xs xl:grid-cols-[1fr_20rem]"
>
	<div class="grid content-start gap-5">
		<div class="grid gap-4 sm:grid-cols-[1fr_6rem]">
			<div class="grid gap-2">
				<Label for="orgName">Organisation name</Label>
				<Input id="orgName" name="orgName" bind:value={b.orgName} required />
			</div>
			<div class="grid gap-2">
				<Label for="initials">Initials</Label>
				<Input id="initials" name="initials" bind:value={b.initials} maxlength={3} />
			</div>
		</div>
		<p class="-mt-3 text-xs text-muted-foreground">Initials are shown in place of a logo until you upload one.</p>
		<div class="grid gap-2">
			<Label for="appName">App name in the browser tab</Label>
			<Input id="appName" name="appName" bind:value={b.appName} maxlength={60} placeholder="Collection Mgr - Lite" />
			<p class="text-xs text-muted-foreground">Shown in the browser tab after each page's name, alone on the dashboard, and with the organisation name when the app is installed on a phone or computer. Collection Mgr - Lite to start.</p>
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			{#each [['light', 'Logo, light mode', data.branding.logoLight], ['dark', 'Logo, dark mode (optional)', data.branding.logoDark]] as [mode, label, current] (mode)}
				<div class="grid gap-2 rounded-lg border border-dashed p-3">
					<Label for="logo_{mode}">{label}</Label>
					{#if current}
						<img src="/admin/branding/logo/{mode}?v={encodeURIComponent(current ?? '')}" alt="" class="h-12 w-12 rounded object-contain {mode === 'dark' ? 'bg-neutral-900' : 'bg-white'}" />
						<label class="flex items-center gap-2 text-xs"><input type="checkbox" name="remove_{mode}" /> Remove this logo</label>
					{/if}
					<input id="logo_{mode}" name="logo_{mode}" type="file" accept="image/svg+xml,image/png,image/jpeg,image/webp" class="text-sm file:mr-3 file:rounded-md file:border file:bg-card file:px-3 file:py-1.5 file:text-sm" />
					<p class="text-xs text-muted-foreground">SVG or PNG, square works best, under 1 MB.{#if mode === 'light'} Also used for the icon when the app is installed.{/if}</p>
				</div>
			{/each}
		</div>

		<div class="grid gap-4 sm:grid-cols-2">
			<div class="grid gap-2">
				<Label for="headerColour">Header colour</Label>
				<div class="flex gap-2">
					<input type="color" bind:value={b.headerColour} class="h-10 w-12 shrink-0 cursor-pointer rounded-md border" aria-label="Pick header colour" />
					<Input id="headerColour" name="headerColour" bind:value={b.headerColour} class="font-mono uppercase" />
				</div>
			</div>
			<div class="grid gap-2">
				<Label for="accentColour">Accent colour</Label>
				<div class="flex gap-2">
					<input type="color" bind:value={b.accentColour} class="h-10 w-12 shrink-0 cursor-pointer rounded-md border" aria-label="Pick accent colour" />
					<Input id="accentColour" name="accentColour" bind:value={b.accentColour} class="font-mono uppercase" />
				</div>
				<p class="text-xs text-muted-foreground">Buttons, links and highlights.</p>
			</div>
		</div>

		<label class="flex items-center gap-2 text-sm">
			<input type="checkbox" name="websiteUsesHeaderColour" bind:checked={b.websiteUsesHeaderColour} class="size-4" />
			Use the same header colour on the public website
		</label>
		{#if !b.websiteUsesHeaderColour}
			<div class="grid gap-2 sm:max-w-xs">
				<Label for="websiteHeaderColour">Website header colour</Label>
				<div class="flex gap-2">
					<input type="color" bind:value={b.websiteHeaderColour} class="h-10 w-12 shrink-0 cursor-pointer rounded-md border" aria-label="Pick website header colour" />
					<Input id="websiteHeaderColour" name="websiteHeaderColour" bind:value={b.websiteHeaderColour} class="font-mono uppercase" />
				</div>
			</div>
		{:else}
			<input type="hidden" name="websiteHeaderColour" value={b.headerColour} />
		{/if}

		<div class="grid gap-2">
			<Label for="footerText">Website footer text</Label>
			<Textarea id="footerText" name="footerText" bind:value={b.footerText} rows={3} />
			<p class="text-xs text-muted-foreground">Shown on the public website only, for example an Acknowledgement of Country.</p>
		</div>
	</div>

	<div class="grid content-start gap-3">
		<p class="text-sm font-medium">Preview</p>
		<div class="overflow-hidden rounded-lg border">
			<div class="flex items-center gap-2 px-3 py-3" style="background:{header};color:{readableOn(header)}">
				<span class="inline-flex size-7 items-center justify-center rounded bg-white text-xs font-bold" style="color:{header}">{b.initials}</span>
				<span class="truncate text-sm font-semibold">{b.orgName}</span>
			</div>
			<div class="grid gap-2 bg-white p-3 text-sm text-neutral-900">
				<span>Links <span style="color:{accent}" class="underline">look like this</span>.</span>
				<span class="w-fit rounded-md px-3 py-1.5 text-sm font-medium" style="background:{accent};color:{readableOn(accent)}">Primary button</span>
			</div>
			<div class="flex items-center gap-2 bg-neutral-950 p-3 text-xs text-neutral-300">
				Dark mode
				<span class="rounded-md px-3 py-1.5 text-sm font-medium" style="background:{darkAccent};color:{readableOn(darkAccent)}">Primary button</span>
			</div>
		</div>
		{#if check.ok}
			<Alert variant="success"><CircleCheck />Both colours pass WCAG AA contrast in light and dark mode. Text colours are picked automatically.</Alert>
		{:else}
			<Alert variant="warning"><TriangleAlert /><span>{check.messages.join(' ')}</span></Alert>
		{/if}
	</div>

	<div class="flex justify-end gap-2 border-t pt-4 xl:col-span-2">
		<Button variant="outline" onclick={() => (b = structuredClone(data.branding))}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save branding</Button>
	</div>
</form>
