<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Button } from '#lib/components/ui/button/index.ts';
	import { Input } from '#lib/components/ui/input/index.ts';
	import { Label } from '#lib/components/ui/label/index.ts';
	import { NativeSelect } from '#lib/components/ui/native-select/index.ts';
	import { Switch } from '#lib/components/ui/switch/index.ts';
	import { Textarea } from '#lib/components/ui/textarea/index.ts';
	import { withToast } from '#lib/forms.ts';

	let { data } = $props();
	// Local copy for editing; the $effect below resets it after each save.
	// svelte-ignore state_referenced_locally
	let w = $state(structuredClone(data.website));
	$effect(() => {
		w = structuredClone(data.website);
	});
	let busy = $state(false);
</script>

<PageHeader
	title="Website"
	description="Words and layout for the public website. Colours and logos come from Branding. Changes show after the next publish."
	helpTopic="settings-website"
/>

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Home and About pages</h2>
		<div class="grid gap-2">
			<Label for="tagline">Tagline</Label>
			<Input id="tagline" name="tagline" bind:value={w.tagline} maxlength={200} placeholder="For example: Objects and stories from our town since 1880" />
			<p class="text-xs text-muted-foreground">One line under "{data.orgName}" on the home page. Leave empty for none.</p>
		</div>
		<div class="grid gap-2">
			<Label for="introText">Welcome text</Label>
			<Textarea id="introText" name="introText" bind:value={w.introText} rows={4} />
			<p class="text-xs text-muted-foreground">Shown on the home page. Simple formatting works: **bold**, *italics*, [link text](https://...) and blank lines between paragraphs.</p>
		</div>
		<div class="grid gap-4 md:grid-cols-3">
			<div class="grid gap-2">
				<Label for="aboutTitle">About page title</Label>
				<Input id="aboutTitle" name="aboutTitle" bind:value={w.aboutTitle} maxlength={60} />
			</div>
		</div>
		<div class="grid gap-2">
			<Label for="aboutText">About page text</Label>
			<Textarea id="aboutText" name="aboutText" bind:value={w.aboutText} rows={8} />
			<p class="text-xs text-muted-foreground">Opening hours, contact details for visitors, history. The About page and its menu link only appear when this has text.</p>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Layout</h2>
		<div class="grid gap-4 md:grid-cols-3">
			<div class="grid gap-2">
				<Label for="featuredCount">Featured objects on the home page</Label>
				<Input id="featuredCount" name="featuredCount" type="number" min={0} max={48} bind:value={w.featuredCount} />
				<p class="text-xs text-muted-foreground">The most recently updated Public objects with an image. 0 hides the section.</p>
			</div>
			<div class="grid gap-2">
				<Label for="gridDensity">Object grid</Label>
				<NativeSelect class="w-full" id="gridDensity" name="gridDensity" bind:value={w.gridDensity}>
					<option value="comfortable">Comfortable (larger pictures)</option>
					<option value="compact">Compact (more per row)</option>
				</NativeSelect>
			</div>
			<div class="grid gap-2">
				<Label for="imagePosition">Image on object pages</Label>
				<NativeSelect class="w-full" id="imagePosition" name="imagePosition" bind:value={w.imagePosition}>
					<option value="left">Beside the details (wide screens)</option>
					<option value="top">Above the details</option>
				</NativeSelect>
			</div>
		</div>
		<div class="flex gap-4">
			<Switch id="showDisplayLocation" name="showDisplayLocation" bind:checked={w.showDisplayLocation} class="mt-0.5" />
			<div class="grid gap-1">
				<Label for="showDisplayLocation">Show "Currently on display at"</Label>
				<p class="text-sm text-muted-foreground">For objects in a location marked as a public display in Locations. Storage locations are never shown.</p>
			</div>
		</div>
	</section>

	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Web address</h2>
		<div class="grid gap-2">
			<Label for="siteUrl">Website address</Label>
			<Input id="siteUrl" name="siteUrl" type="url" bind:value={w.siteUrl} placeholder="https://collection.example.org" />
			<p class="text-xs text-muted-foreground">
				Used for share previews and search engines. When this app serves the website, use its own address with nothing after the domain.
				If you host the downloaded site in a folder of another website, include the folder, for example https://council.example.gov.au/collection.
			</p>
		</div>
	</section>

	<div class="flex justify-end gap-2">
		<Button variant="outline" onclick={() => (w = structuredClone(data.website))}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save website settings</Button>
	</div>
</form>
