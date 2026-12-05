<script lang="ts">
	import { enhance } from '$app/forms';
	import { PageHeader } from '#lib/components/help/index.ts';
	import { Badge } from '#lib/components/ui/badge/index.ts';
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
	// svelte-ignore state_referenced_locally
	let f = $state(structuredClone(data.features));
	$effect(() => {
		f = structuredClone(data.features);
	});
	let busy = $state(false);
</script>

<PageHeader
	title="Website"
	description="Switch the public website on or off, and set its words and layout. Colours and logos come from Branding. Switches apply straight away; words and layout show after the next publish."
	helpTopic="settings-website"
/>

<form method="POST" action="?/save" use:enhance={withToast({ setBusy: (v) => (busy = v) })} class="grid gap-6">
	<section class="grid gap-4 rounded-xl border bg-card p-5 shadow-xs">
		<h2 class="text-lg font-semibold">Public website</h2>
		<div class="flex gap-4">
			<Switch id="publicWebsite" name="publicWebsite" bind:checked={f.publicWebsite} class="mt-0.5" />
			<div class="grid flex-1 gap-1">
				<Label for="publicWebsite">Public website <Badge variant={f.publicWebsite ? 'success' : 'secondary'}>{f.publicWebsite ? 'On' : 'Off'}</Badge></Label>
				<p class="text-sm text-muted-foreground">
					A fast static website of objects marked Public, with your branding. It is rebuilt when someone clicks Publish website, so
					visitors never touch your database. While off, the site address goes to the staff sign in page.
				</p>
				<p class="text-xs text-muted-foreground">
					Switching off takes the website down straight away; switching on again brings back the last published version. You can
					publish and preview while it is off. <a href="/admin/website" class="underline">Go to publishing</a>
				</p>
				<div class="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-2">
					<div class="grid gap-2">
						<Label for="autoPublish">Auto publish</Label>
						<NativeSelect class="w-full" id="autoPublish" name="autoPublish" bind:value={f.autoPublish}>
							<option value="off">Off, publish by hand</option>
							<option value="nightly">Every night</option>
							<option value="after-changes">A set time after the last change</option>
						</NativeSelect>
					</div>
					{#if f.autoPublish === 'after-changes'}
						<div class="grid gap-2">
							<Label for="delay">Minutes after the last change</Label>
							<Input id="delay" name="autoPublishDelayMinutes" type="number" min={5} max={1440} bind:value={f.autoPublishDelayMinutes} />
						</div>
					{:else}
						<input type="hidden" name="autoPublishDelayMinutes" value={f.autoPublishDelayMinutes} />
					{/if}
					{#if f.autoPublish === 'nightly'}
						<div class="grid gap-2">
							<Label for="hour">Hour of the night (0 to 23)</Label>
							<Input id="hour" name="autoPublishHour" type="number" min={0} max={23} bind:value={f.autoPublishHour} />
						</div>
					{:else}
						<input type="hidden" name="autoPublishHour" value={f.autoPublishHour} />
					{/if}
					<p class="text-xs text-muted-foreground sm:col-span-2">
						Off by default. Auto publish only runs when something has changed since the last publish, and uses the time zone in
						Defaults.
					</p>
				</div>
			</div>
		</div>

		<div class="flex gap-4 border-t pt-4">
			<Switch id="builtSiteDownload" name="builtSiteDownload" bind:checked={f.builtSiteDownload} class="mt-0.5" />
			<div class="grid flex-1 gap-1">
				<Label for="builtSiteDownload">Built site download <Badge variant={f.builtSiteDownload ? 'success' : 'secondary'}>{f.builtSiteDownload ? 'On' : 'Off'}</Badge></Label>
				<p class="text-sm text-muted-foreground">Lets Admins download the last published website as plain files, to host somewhere else such as council web hosting.</p>
			</div>
		</div>
	</section>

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
				<Label for="objectsPerPage">Objects per page</Label>
				<Input id="objectsPerPage" name="objectsPerPage" type="number" min={12} max={200} bind:value={w.objectsPerPage} />
				<p class="text-xs text-muted-foreground">How many objects each page of the Objects list and collection pages shows (12 to 200). Smaller pages load faster on phones.</p>
			</div>
			<div class="grid gap-2">
				<Label for="gridDensity">Starting list view</Label>
				<NativeSelect class="w-full" id="gridDensity" name="gridDensity" bind:value={w.gridDensity}>
					<option value="comfortable">Comfortable grid (larger pictures)</option>
					<option value="compact">Compact grid (more per row)</option>
					<option value="table">Table (one row each)</option>
				</NativeSelect>
				<p class="text-xs text-muted-foreground">How the Objects, Stories and Collections lists look at first. Visitors can switch view on each list, and their browser remembers the choice.</p>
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
		<Button variant="outline" onclick={() => ((w = structuredClone(data.website)), (f = structuredClone(data.features)))}>Cancel</Button>
		<Button type="submit" disabled={busy}>Save website settings</Button>
	</div>
</form>
